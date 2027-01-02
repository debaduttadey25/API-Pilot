import type { RequestDraft, SendRequestInput } from '../../shared/request'
import type { RequestError, SendResult } from '../../shared/response'
import {
  effectiveVariables,
  found,
  interpolate,
  type Environments,
  type VariableValue
} from '../../shared/variables'
import { substitute } from '../http/substitute'
import type { Execution } from './history.service'
import { LOOKS_SECRET, type VariableChange } from './environment.service'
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
  history?: { record: (execution: Execution) => Promise<void> }
  environments?: {
    load: (workspaceId: string) => Promise<Environments>
    apply: (environmentId: string, changes: VariableChange[]) => Promise<number>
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

const MAX_KEPT = 30
const MAX_KEPT_BYTES = 100 * 1024 * 1024

export function createRequestService({ readFile, userAgent, scriptWorker, environments, history }: Dependencies) {
  const running = new Map<string, AbortController>()
  /** Bodies that can still be saved to disk, newest last. */
  const received = new Map<string, ReceivedBody>()

  /** Results of recent sends, for saving with their tab. */
  const results = new Map<string, SendResult>()

  function keep(requestId: string, body: ReceivedBody): void {
    received.set(requestId, body)
    let total = 0
    for (const { data } of received.values()) total += data.length
    // Oldest go first, so many open tabs cannot grow memory without limit.
    for (const [id, { data }] of received) {
      if (received.size <= 1 || (total <= MAX_KEPT_BYTES && received.size <= MAX_KEPT)) break
      received.delete(id)
      total -= data.length
    }
  }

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

  /** The URL as sent, but safe to store: no secret values and no password. */
  function recordedUrl(
    template: string,
    variables: Map<string, VariableValue>,
    secrets: Set<string>
  ): string {
    let filled = interpolate(template, (name) => {
      const variable = variables.get(name)
      return found(variable, variable?.secret ? '••••••' : variable?.value)
    })
    // A script may have pasted a secret value straight into the URL.
    for (const secret of secrets) {
      for (const form of [secret, encodeURIComponent(secret), encodeURI(secret)]) {
        filled = filled.replaceAll(form, '••••••')
      }
    }
    return filled.replace(/^([a-z][a-z0-9+.-]*:\/\/[^/?#@]*?):[^/?#@]*@/i, '$1:••••••@')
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
    // Very short values would mask unrelated parts of a URL.
    const secrets = new Set<string>()
    const noteSecret = ({ secret, value }: VariableValue): void => {
      if (secret && value.length >= 3) secrets.add(value)
    }
    variables.all.forEach(noteSecret)

    const values = (map: Map<string, VariableValue>): Record<string, string> =>
      Object.fromEntries([...map].map(([name, v]) => [name, v.value]))
    const scriptVariables = () => ({
      effective: values(variables.all),
      environment: values(variables.environmentOnly)
    })

    /** Takes on what a script set, for this send and, for the environment, permanently. */
    async function absorb({ overrides, changes }: ScriptOutcome): Promise<void> {
      for (const [name, value] of Object.entries(overrides)) {
        const secret = variables.all.get(name)?.secret ?? LOOKS_SECRET.test(name)
        const literal = value.includes('{{')
        const next: VariableValue = { value, secret, literal, source: 'environment' }
        variables.all.set(name, next)
        noteSecret(next)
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
      const rejected = await environments.apply(variables.activeId, changes)
      if (rejected) logs.push(`${rejected} variable change(s) were invalid or over the limit.`)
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
    let answered = false
    /** Set once the request is ready to go out; only those are history. */
    let attempted: { url: string; method: string; at: number } | undefined

    async function remember(status: number | null, error: RequestError['code'] | null, ms?: number) {
      if (!attempted || !context || !history) return
      try {
        await history.record({
          workspaceId: context.workspaceId,
          savedId: context.savedId ?? null,
          method: attempted.method,
          url: attempted.url,
          status,
          durationMs: ms ?? Math.round(performance.now() - attempted.at),
          error,
          draft
        })
      } catch {
        // A history problem must never cost the user their response.
        logs.push('This request could not be added to history.')
      }
    }

    try {
      signal.throwIfAborted()
      const filled = substitute(effective, variables.all)
      unresolved = filled.unresolved
      const prepared = prepareRequest(filled.draft, readFile, userAgent)
      attempted = {
        url: recordedUrl(effective.url, variables.all, secrets),
        method: prepared.method,
        at: performance.now()
      }
      const { response, data } = await sendHttp(prepared, {
        signal,
        followRedirects: draft.options.followRedirects,
        verifyTls: draft.options.verifyTls,
        secretHeaders: [
          ...filled.secretHeaders,
          ...prepared.headers
            .filter(([, value]) => [...secrets].some((secret) => value.includes(secret)))
            .map(([name]) => name),
          ...(filled.draft.auth.type === 'apikey' && filled.draft.auth.apiKeyIn === 'header'
            ? [filled.draft.auth.apiKeyName]
            : [])
        ]
      })
      const fileName = suggestFileName(response.headers, response.finalUrl)
      keep(requestId, { data, fileName })
      answered = true
      await remember(response.status, null, response.timeMs)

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
      const failure = toRequestError(cause)
      // A failure in the test script comes after the request was already recorded.
      if (!answered) await remember(null, failure.code)
      return {
        ok: false,
        error: failure,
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

      const { timeoutMs } = draft.options
      const timer = timeoutMs
        ? setTimeout(() => {
            controller.abort(
              new RequestFailure('TIMEOUT', `No complete response within ${timeoutMs} ms.`)
            )
          }, timeoutMs)
        : undefined

      try {
        const result = await execute(requestId, draft, context, controller.signal)
        results.set(requestId, result)
        if (results.size > MAX_KEPT) results.delete(results.keys().next().value!)
        return result
      } finally {
        clearTimeout(timer)
        if (running.get(requestId) === controller) running.delete(requestId)
      }
    },

    keep,

    result(requestId: string): SendResult | undefined {
      return results.get(requestId)
    },

    received(requestId: string): ReceivedBody | undefined {
      return received.get(requestId)
    },

    cancel(requestId: string): boolean {
      const controller = running.get(requestId)
      controller?.abort(new RequestFailure('CANCELLED', 'Request cancelled.'))
      return controller !== undefined
    }
  }
}
