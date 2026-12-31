import type { KeyValue, RequestDraft } from '@shared/request'
import type { SendResult } from '@shared/response'
import { create } from 'zustand'
import { newDraft } from '@/lib/request'
import { paramsFromUrl, urlWithParams } from '@/lib/url'
import { requestService } from '@/services/request.service'
import { useEnvironmentStore } from './environment.store'
import { useHistoryStore } from './history.store'
import { useUiStore } from './ui.store'

export interface SavedRef {
  id: string
  name: string
}

/** The request being edited, and which saved request it came from. */
interface RequestState {
  draft: RequestDraft
  /** Null while the request has never been saved. */
  saved: SavedRef | null
  /** The draft as last saved or opened; differing from it means unsaved changes. */
  baseline: string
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
  /** Replaces the editor contents, dropping any response on screen. */
  /** `clean` treats an unsaved draft as unchanged, for requests that can be reopened anyway. */
  replace: (draft: RequestDraft, saved: SavedRef | null, options?: { clean: boolean }) => void
  markSaved: (draft: RequestDraft, saved: SavedRef) => void
  /** The saved copy was deleted: keep the text, but treat it as unsaved. */
  detach: () => void
}

const EMPTY = JSON.stringify(newDraft())

export const isDirty = (state: Pick<RequestState, 'draft' | 'baseline'>): boolean =>
  JSON.stringify(state.draft) !== state.baseline

export const useRequestStore = create<RequestState>()((set, get) => ({
  draft: newDraft(),
  saved: null,
  baseline: EMPTY,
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
      const { workspaceId, activeEnvironments } = useUiStore.getState()
      const context = workspaceId
        ? {
            workspaceId,
            environmentId: activeEnvironments[workspaceId] || null,
            savedId: get().saved?.id
          }
        : undefined
      const reply = await requestService.send({ requestId, draft: get().draft, context })
      // Refreshed even if the editor has moved on: the request was still sent.
      if (workspaceId) await useHistoryStore.getState().load(workspaceId)
      if (reply.ok && reply.data.variablesChanged && workspaceId) {
        await useEnvironmentStore.getState().load(workspaceId)
      }
      // The editor may have moved on to another request while this one was in flight.
      if (get().requestId !== requestId) return
      set(reply.ok ? { result: reply.data } : { failure: reply.error.message })
    } catch {
      if (get().requestId === requestId) set({ failure: 'The request could not be sent.' })
    } finally {
      if (get().requestId === requestId) set({ requestId: null })
    }
  },

  cancel: async () => {
    const { requestId } = get()
    if (requestId) await requestService.cancel(requestId)
  },

  replace: (draft, saved, options) => {
    void get().cancel()
    set({
      draft,
      saved,
      baseline: saved || options?.clean ? JSON.stringify(draft) : EMPTY,
      requestId: null,
      result: null,
      resultId: null,
      failure: null
    })
  },
  markSaved: (draft, saved) => set({ saved, baseline: JSON.stringify(draft) }),
  detach: () => set({ saved: null, baseline: EMPTY })
}))
