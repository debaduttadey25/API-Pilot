import type { KeyValue, RequestDraft } from '@shared/request'
import type { SendResult } from '@shared/response'
import { create } from 'zustand'
import { newDraft } from '@/lib/request'
import { paramsFromUrl, urlWithParams } from '@/lib/url'
import { requestService } from '@/services/request.service'

/** The request being edited. Held in memory only until Phase 5 adds storage. */
interface RequestState {
  draft: RequestDraft
  /** Set while a request is in flight. */
  requestId: string | null
  result: SendResult | null
  /** Identifies the response on screen when asking main to save it. */
  resultId: string | null
  /** The bridge itself refused the call, for example because a value was too large. */
  failure: string | null

  update: (patch: Partial<RequestDraft>) => void
  setUrl: (url: string) => void
  setParams: (params: KeyValue[]) => void
  send: () => Promise<void>
  cancel: () => Promise<void>
}

export const useRequestStore = create<RequestState>()((set, get) => ({
  draft: newDraft(),
  requestId: null,
  result: null,
  resultId: null,
  failure: null,

  update: (patch) => set(({ draft }) => ({ draft: { ...draft, ...patch } })),
  setUrl: (url) =>
    set(({ draft }) => ({ draft: { ...draft, url, params: paramsFromUrl(url, draft.params) } })),
  setParams: (params) =>
    set(({ draft }) => ({ draft: { ...draft, params, url: urlWithParams(draft.url, params) } })),

  send: async () => {
    if (get().requestId) return
    const requestId = crypto.randomUUID()
    set({ requestId, result: null, resultId: requestId, failure: null })
    try {
      const reply = await requestService.send({ requestId, draft: get().draft })
      set(reply.ok ? { result: reply.data } : { failure: reply.error.message })
    } catch {
      set({ failure: 'The request could not be sent.' })
    } finally {
      set({ requestId: null })
    }
  },

  cancel: async () => {
    const { requestId } = get()
    if (requestId) await requestService.cancel(requestId)
  }
}))
