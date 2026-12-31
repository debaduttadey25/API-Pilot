import type { RequestDraft, SendRequestInput } from '../../shared/request'
import type { RequestError, SendResult } from '../../shared/response'
import { effectiveVariables, type Environments, type VariableValue } from '../../shared/variables'
import { substitute } from '../http/substitute'
import type { VariableChange } from './environment.service'
import { prepareRequest, type FileContent } from '../http/build'
import { RequestFailure, toRequestError } from '../http/errors'
import { sendHttp } from '../http/send'
import { runScript, type ScriptOutcome, type ScriptRequest } from '../scripting/sandbox'
import { suggestFileName } from './filename'

export interface ReceivedBody {
  data: Buffer
  fileName: string
}

interface Dependencies {
  readFile: (token: string) => FileContent
  userAgent: string
  /** Built file of scripting/worker.ts. */
  scriptWorker: string
  environments?: {
    load: (workspaceId: string) => Promise<Environments>
    apply: (environmentId: string, changes: VariableChange[]) => Promise<void>
  }
}

type Context = SendRequestInput['context']

function scriptView(draft: RequestDraft): ScriptRequest {
  const { type } = draft.body
  return {
    method: draft.method,
    url: draft.url,
    headers: draft.headers.filter((h) => h.enabled && h.key).map((h) => [h.key, h.value]),
    body: type === 'json' ? draft.body.json : type === 'text' ? draft.body.text : ''
  }
}

function applyScript(draft: RequestDraft, view: ScriptRequest): RequestDraft {
  const method = view.method as RequestDraft['method']
  return {
    ...draft,
    method,
    url: view.url,
    headers: view.headers.map(([key, value], i) => ({
      id: String(i),
      key,
      value,
      enabled: true
    })),
    body: {
      ...draft.body,
      json: draft.body.type === 'json' ? view.body : draft.body.json,
      text: draft.body.type === 'text' ? view.body : draft.body.text
    }
  }
}

export function createRequestService({ readFile, userAgent, scriptWorker, environments }: Dependencies) {
  const running = new Map<string, AbortController>()
  /** Only the response on screen can be saved, so only one is kept. */
  let received: (ReceivedBody & { requestId: string }) | undefined

  async function loadVariables(context: Context) {
    const environmentOnly = new Map<string, VariableValue>()
    if (!context || !environments) return { all: environmentOnly, environmentOnly, activeId: null }
    const loaded = await environments.load(context.workspaceId)
    const active = loaded.environments.find((e) => e.id === context.environmentId)
    for (const v of active?.variables ?? []) {
      if (v.enabled && v.name) {
        environmentOnly.set(v.name, { value: v.value, secret: v.secret, source: 'environment' })
      }
    }
    return {
      all: effectiveVariables(loaded, context.environmentId),
      environmentOnly,
      activeId: active?.id ?? null
    }
  }

  async function execute(
    requestId: string,
    draft: RequestDraft,
    context: Context,
    signal: AbortSignal
  ): Promise<SendResult> {
    const logs: string[] = []
    let effective = draft
    let variablesChanged = false
    const variables = await loadVariables(context)

    const values = (map: Map<string, VariableValue>): Record<string, string> =>
      Object.fromEntries([...map].map(([name, v]) => [name, v.value]))
    const scriptVariables = () => ({
      effective: values(variables.all),
      environment: values(variables.environmentOnly)
    })

    /** Takes on what a script set, for this send and, for the environment, permanently. */
    async function absorb({ overrides, changes }: ScriptOutcome): Promise<void> {
      for (const [name, value] of Object.entries(overrides)) {
        const secret = variables.all.get(name)?.secret ?? false
        variables.all.set(name, { value, secret, source: 'environment' })
      }
      for (const { name, value } of changes) {
        if (value === null) {
          variables.all.delete(name)
          variables.environmentOnly.delete(name)
        }
      }
      if (!changes.length) return
      if (!variables.activeId || !environments) {
        logs.push('No environment is selected, so pm.environment changes were not saved.')
        return
      }
      await environments.apply(variables.activeId, changes)
      variablesChanged = true
    }

    if (draft.preRequestScript.trim()) {
      const pre = await runScript(
        scriptWorker,
        draft.preRequestScript,
        { request: scriptView(draft), variables: scriptVariables() },
        { signal }
      )
      logs.push(...pre.logs)
      if (signal.aborted) return { ok: false, error: toRequestError(signal.reason), tests: [], logs }
      if (pre.error) {
        const error: RequestError = {
          code: 'SCRIPT',
          message: 'The pre-request script failed, so nothing was sent.',
          detail: pre.error
        }
        return { ok: false, error, tests: [], logs }
      }
      effective = applyScript(draft, pre.request)
      await absorb(pre)
    }

    let unresolved: string[] = []
    try {
      signal.throwIfAborted()
      const filled = substitute(effective, variables.all)
      unresolved = filled.unresolved
      const prepared = prepareRequest(filled.draft, readFile, userAgent)
      const { response, data } = await sendHttp(prepared, {
        signal,
        followRedirects: draft.options.followRedirects,
        verifyTls: draft.options.verifyTls,
        secretHeaders: [
          ...filled.secretHeaders,
          ...(filled.draft.auth.type === 'apikey' && filled.draft.auth.apiKeyIn === 'header'
            ? [filled.draft.auth.apiKeyName]
            : [])
        ]
      })
      const fileName = suggestFileName(response.headers, response.finalUrl)
      received = { requestId, data, fileName }

      if (!draft.testScript.trim()) {
        return { ok: true, response, tests: [], logs, unresolved, variablesChanged }
      }
      const post = await runScript(
        scriptWorker,
        draft.testScript,
        { request: scriptView(effective), response, variables: scriptVariables() },
        { signal }
      )
      logs.push(...post.logs)
      await absorb(post)
      return {
        ok: true,
        response,
        tests: post.tests,
        logs,
        unresolved,
        variablesChanged,
        scriptError: post.error
      }
    } catch (error) {
      // An abort surfaces as a generic AbortError; the reason says why it happened.
      const cause = signal.aborted ? signal.reason : error
      return {
        ok: false,
        error: toRequestError(cause),
        tests: [],
        logs,
        unresolved,
        variablesChanged
      }
    }
  }

  return {
    async send({ requestId, draft, context }: SendRequestInput): Promise<SendResult> {
      running.get(requestId)?.abort()
      const controller = new AbortController()
      running.set(requestId, controller)
      received = undefined

      const { timeoutMs } = draft.options
      const timer = timeoutMs
        ? setTimeout(() => {
            controller.abort(
              new RequestFailure('TIMEOUT', `No complete response within ${timeoutMs} ms.`)
            )
          }, timeoutMs)
        : undefined

      try {
        return await execute(requestId, draft, context, controller.signal)
      } finally {
        clearTimeout(timer)
        if (running.get(requestId) === controller) running.delete(requestId)
      }
    },

    received(requestId: string): ReceivedBody | undefined {
      return received?.requestId === requestId ? received : undefined
    },

    cancel(requestId: string): boolean {
      const controller = running.get(requestId)
      controller?.abort(new RequestFailure('CANCELLED', 'Request cancelled.'))
      return controller !== undefined
    }
  }
}
