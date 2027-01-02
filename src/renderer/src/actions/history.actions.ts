import { sameRequest } from '@/lib/tabs'
import { unwrap } from '@/services/library.service'
import { useHistoryStore } from '@/stores/history.store'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore } from '@/stores/modal.store'
import { allTabs, useRequestStore } from '@/stores/request.store'

const api = () => window.apiPilot.history
const workspaceId = () => useLibraryStore.getState().library!.workspaceId
const fail = (error: unknown): void =>
  useModalStore.getState().open({ type: 'error', message: (error as Error).message })

/**
 * Shows an old request. A tab that already holds it is switched to; otherwise it opens as an
 * unsaved draft, so saving never overwrites a saved request with an older version by accident.
 */
async function show(id: string, exactly: boolean): Promise<void> {
  const { draft } = await unwrap(api().get(id))
  const state = useRequestStore.getState()
  const mine = allTabs(state).filter((t) => t.workspaceId === state.workspaceId)
  const tab =
    mine.find((t) => sameRequest(t.draft, draft)) ??
    // The tab opened from this entry counts even after editing, unless it is to be run.
    (exactly ? undefined : mine.find((t) => t.historyId === id))
  if (tab) state.activate(tab.id)
  else state.open(draft, null, { clean: true, historyId: id })
}

export const openHistory = (id: string): void => void show(id, false).catch(fail)

export const rerunHistory = (id: string): void =>
  void show(id, true)
    .then(() => useRequestStore.getState().send())
    .catch(fail)

/** Opens the entry in a tab and asks which collection to save it in. */
export const saveHistory = (id: string): void =>
  void show(id, true)
    .then(() => useModalStore.getState().open({ type: 'save' }))
    .catch(fail)

async function change(task: () => Promise<unknown>): Promise<void> {
  try {
    await task()
    await useHistoryStore.getState().load(workspaceId())
  } catch (error) {
    fail(error)
  }
}

export const deleteHistory = (id: string): Promise<void> => change(() => unwrap(api().remove(id)))

export function clearHistory(): void {
  useModalStore.getState().open({
    type: 'confirm',
    title: 'Clear history?',
    message: 'Every history entry in this workspace will be permanently deleted.',
    confirmLabel: 'Clear',
    onConfirm: () => void change(() => unwrap(api().clear(workspaceId())))
  })
}
