import type { KeyValue, RequestDraft } from '@shared/request'
import type { SendResult } from '@shared/response'
import type { Session } from '@shared/session'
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

/** Everything one open request owns. */
export interface RequestTab {
  id: string
  /** Null only before the first workspace has loaded. */
  workspaceId: string | null
  draft: RequestDraft
  /** Null while the request has never been saved. */
  saved: SavedRef | null
  /** The history entry this tab was opened from, so clicking it again comes back here. */
  historyId: string | null
  /** The draft as last saved or opened; differing from it means unsaved changes. */
  baseline: string
  /** Set while a request is in flight. */
  requestId: string | null
  result: SendResult | null
  /** Identifies the response on screen when asking main to save it. */
  resultId: string | null
  /** The bridge itself refused the call, for example because a value was too large. */
  failure: string | null
}

/**
 * The active tab's fields sit at the top level, where the editor reads them. The other
 * tabs wait in `others`, so a response can still be delivered to one that is not showing.
 */
interface RequestState extends RequestTab {
  /** Tab ids, left to right, across all workspaces. */
  order: string[]
  others: Record<string, RequestTab>

  update: (patch: Partial<RequestDraft>) => void
  setUrl: (url: string) => void
  setParams: (params: KeyValue[]) => void
  send: () => Promise<void>
  cancel: () => Promise<void>
  /** Brings back the tabs from last time, before anything else has been opened. */
  restore: (session: Session) => void
  /** Adds a tab showing this request, or takes over the current one if it is untouched. */
  open: (draft: RequestDraft, saved: SavedRef | null, options?: { clean?: boolean; historyId?: string }) => string
  newTab: () => string
  activate: (tabId: string) => void
  /** Closes without asking; the caller confirms if there are unsaved changes. */
  close: (tabId: string) => void
  /** Shows this workspace's tabs, and forgets those of workspaces that no longer exist. */
  showWorkspace: (workspaceId: string, existing: string[]) => void
  markSaved: (tabId: string, draft: RequestDraft, saved: SavedRef) => void
  rename: (savedId: string, name: string) => void
  /** Saved copies that were deleted keep their text, but count as unsaved. */
  detachMissing: (workspaceId: string, existing: Set<string>) => void
}

const EMPTY = JSON.stringify(newDraft())

const blank = (workspaceId: string | null): RequestTab => ({
  id: crypto.randomUUID(),
  workspaceId,
  draft: newDraft(),
  saved: null,
  historyId: null,
  baseline: EMPTY,
  requestId: null,
  result: null,
  resultId: null,
  failure: null
})

export const isDirty = (tab: Pick<RequestTab, 'draft' | 'baseline'>): boolean =>
  JSON.stringify(tab.draft) !== tab.baseline

/** Nothing would be lost by reusing it. */
const isUntouched = (tab: RequestTab): boolean =>
  !tab.saved && !tab.requestId && !tab.result && JSON.stringify(tab.draft) === EMPTY

const snapshot = (state: RequestTab): RequestTab => ({
  id: state.id,
  workspaceId: state.workspaceId,
  draft: state.draft,
  saved: state.saved,
  historyId: state.historyId,
  baseline: state.baseline,
  requestId: state.requestId,
  result: state.result,
  resultId: state.resultId,
  failure: state.failure
})

export const findTab = (state: RequestState, tabId: string): RequestTab | undefined =>
  state.id === tabId ? state : state.others[tabId]

export const allTabs = (state: RequestState): RequestTab[] =>
  state.order.map((id) => findTab(state, id)!)

export const useRequestStore = create<RequestState>()((set, get) => {
  const patch = (tabId: string, change: Partial<RequestTab>): void =>
    set((state) => {
      if (state.id === tabId) return change
      const tab = state.others[tabId]
      return tab ? { others: { ...state.others, [tabId]: { ...tab, ...change } } } : state
    })

  /** Puts `tab` on screen and parks the one that was there. */
  const show = (tab: RequestTab, order = get().order): void => {
    const state = get()
    const others = { ...state.others, [state.id]: snapshot(state) }
    delete others[tab.id]
    // A closed tab is not in the new order, so it is not kept either.
    for (const id of Object.keys(others)) if (!order.includes(id)) delete others[id]
    set({ ...snapshot(tab), others, order })
  }

  const add = (tab: RequestTab): string => {
    show(tab, [...get().order, tab.id])
    return tab.id
  }

  const first = blank(null)

  return {
    ...first,
    order: [first.id],
    others: {},

    update: (change) => set(({ draft }) => ({ draft: { ...draft, ...change } })),
    setUrl: (url) =>
      set(({ draft }) => ({ draft: { ...draft, url, params: paramsFromUrl(url, draft.params) } })),
    setParams: (params) =>
      set(({ draft }) => ({ draft: { ...draft, params, url: urlWithParams(draft.url, params) } })),

    send: async () => {
      const { id: tabId, requestId: busy, draft, saved } = get()
      if (busy) return
      const requestId = crypto.randomUUID()
      set({ requestId, result: null, resultId: requestId, failure: null })
      /** False once the tab has been closed, or has started another send. */
      const current = (): boolean => findTab(get(), tabId)?.requestId === requestId
      try {
        const { workspaceId, activeEnvironments } = useUiStore.getState()
        const context = workspaceId
          ? {
              workspaceId,
              environmentId: activeEnvironments[workspaceId] || null,
              savedId: saved?.id
            }
          : undefined
        const reply = await requestService.send({ requestId, draft, context })
        // Refreshed even if the tab is gone: the request was still sent.
        if (workspaceId && useUiStore.getState().workspaceId === workspaceId) {
          await useHistoryStore.getState().load(workspaceId)
          if (reply.ok && reply.data.variablesChanged) {
            await useEnvironmentStore.getState().load(workspaceId)
          }
        }
        if (!current()) return
        patch(tabId, reply.ok ? { result: reply.data } : { failure: reply.error.message })
      } catch {
        if (current()) patch(tabId, { failure: 'The request could not be sent.' })
      } finally {
        if (current()) patch(tabId, { requestId: null })
      }
    },

    cancel: async () => {
      const { requestId } = get()
      if (requestId) await requestService.cancel(requestId)
    },

    restore: ({ tabs, activeId }) => {
      const restored = tabs.map(({ dirty, ...tab }): RequestTab => ({
        ...tab,
        // An empty baseline matches no draft, which keeps the tab marked unsaved.
        baseline: dirty ? '' : JSON.stringify(tab.draft),
        requestId: null,
        failure: null
      }))
      const active = restored.find((t) => t.id === activeId) ?? restored.at(-1)
      if (!active) return
      set({
        ...active,
        order: restored.map((t) => t.id),
        others: Object.fromEntries(restored.filter((t) => t !== active).map((t) => [t.id, t]))
      })
    },

    open: (draft, saved, options) => {
      const state = get()
      const content = {
        draft,
        saved,
        historyId: options?.historyId ?? null,
        baseline: saved || options?.clean ? JSON.stringify(draft) : EMPTY
      }
      if (isUntouched(state)) {
        set(content)
        return state.id
      }
      return add({ ...blank(state.workspaceId), ...content })
    },

    newTab: () => add(blank(get().workspaceId)),

    activate: (tabId) => {
      const tab = get().others[tabId]
      if (tab) show(tab)
    },

    close: (tabId) => {
      const state = get()
      const closing = findTab(state, tabId)
      if (!closing) return
      if (closing.requestId) void requestService.cancel(closing.requestId)

      const siblings = allTabs(state).filter((t) => t.workspaceId === closing.workspaceId)
      let order = state.order.filter((id) => id !== tabId)
      if (tabId !== state.id) {
        const others = { ...state.others }
        delete others[tabId]
        set({ order, others })
        return
      }
      // Move to the neighbour on the right, then on the left; never leave no tab at all.
      const at = siblings.findIndex((t) => t.id === tabId)
      let next = siblings[at + 1] ?? siblings[at - 1]
      if (!next) {
        next = blank(closing.workspaceId)
        order = [...order, next.id]
      }
      show(next, order)
    },

    showWorkspace: (workspaceId, existing) => {
      // The tab that was open before any workspace loaded belongs to the first one.
      if (get().workspaceId === null) set({ workspaceId })
      const state = get()
      if (state.workspaceId !== workspaceId) {
        const mine = allTabs(state).filter((t) => t.workspaceId === workspaceId)
        const next = mine.at(-1)
        if (next) show(next)
        else add(blank(workspaceId))
      }
      const keep = allTabs(get()).filter((t) => existing.includes(t.workspaceId!))
      if (keep.length === get().order.length) return
      const order = keep.map((t) => t.id)
      set({
        order,
        others: Object.fromEntries(Object.entries(get().others).filter(([id]) => order.includes(id)))
      })
    },

    markSaved: (tabId, draft, saved) => patch(tabId, { saved, baseline: JSON.stringify(draft) }),

    rename: (savedId, name) => {
      for (const tab of allTabs(get())) {
        if (tab.saved?.id === savedId) patch(tab.id, { saved: { id: savedId, name } })
      }
    },

    detachMissing: (workspaceId, existing) => {
      for (const tab of allTabs(get())) {
        if (tab.workspaceId === workspaceId && tab.saved && !existing.has(tab.saved.id)) {
          patch(tab.id, { saved: null, baseline: EMPTY })
        }
      }
    }
  }
})
