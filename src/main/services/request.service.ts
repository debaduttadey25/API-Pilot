import type { RequestDraft, SendRequestInput } from '../../shared/request'
import type { RequestError, SendResult } from '../../shared/response'
import { prepareRequest, type FileContent } from '../http/build'
import { RequestFailure, toRequestError } from '../http/errors'
import { sendHttp } from '../http/send'
import { runScript, type ScriptRequest } from '../scripting/sandbox'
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
}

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

export function createRequestService({ readFile, userAgent, scriptWorker }: Dependencies) {
  const running = new Map<string, AbortController>()
  /** Only the response on screen can be saved, so only one is kept. */
  let received: (ReceivedBody & { requestId: string }) | undefined

  async function execute(
    requestId: string,
    draft: RequestDraft,
    signal: AbortSignal
  ): Promise<SendResult> {
    const logs: string[] = []
    let effective = draft

    if (draft.preRequestScript.trim()) {
      const pre = await runScript(
        scriptWorker,
        draft.preRequestScript,
        { request: scriptView(draft) },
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
    }

    try {
      signal.throwIfAborted()
      const prepared = prepareRequest(effective, readFile, userAgent)
      const { response, data } = await sendHttp(prepared, {
        signal,
        followRedirects: draft.options.followRedirects,
        verifyTls: draft.options.verifyTls,
        secretHeaders:
          draft.auth.type === 'apikey' && draft.auth.apiKeyIn === 'header'
            ? [draft.auth.apiKeyName]
            : []
      })
      const fileName = suggestFileName(response.headers, response.finalUrl)
      received = { requestId, data, fileName }

      if (!draft.testScript.trim()) return { ok: true, response, tests: [], logs }
      const post = await runScript(
        scriptWorker,
        draft.testScript,
        { request: scriptView(effective), response },
        { signal }
      )
      return {
        ok: true,
        response,
        tests: post.tests,
        logs: [...logs, ...post.logs],
        scriptError: post.error
      }
    } catch (error) {
      // An abort surfaces as a generic AbortError; the reason says why it happened.
      const cause = signal.aborted ? signal.reason : error
      return { ok: false, error: toRequestError(cause), tests: [], logs }
    }
  }

  return {
    async send({ requestId, draft }: SendRequestInput): Promise<SendResult> {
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
        return await execute(requestId, draft, controller.signal)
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
