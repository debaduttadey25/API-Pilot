import { useModalStore } from '@/stores/modal.store'
import { allTabs, findTab, isDirty, useRequestStore } from '@/stores/request.store'

export function closeTab(tabId = useRequestStore.getState().id): void {
  const tab = findTab(useRequestStore.getState(), tabId)
  if (!tab) return
  const close = (): void => useRequestStore.getState().close(tabId)
  if (!isDirty(tab)) return close()
  useModalStore.getState().open({
    type: 'confirm',
    title: 'Discard unsaved changes?',
    message: 'This request has changes that are not saved. Closing the tab loses them.',
    confirmLabel: 'Discard',
    onConfirm: close
  })
}

/** Moves to the next or previous tab, wrapping round. */
export function cycleTab(step: 1 | -1): void {
  const state = useRequestStore.getState()
  const tabs = allTabs(state).filter((t) => t.workspaceId === state.workspaceId)
  const at = tabs.findIndex((t) => t.id === state.id)
  state.activate(tabs[(at + step + tabs.length) % tabs.length]!.id)
}
