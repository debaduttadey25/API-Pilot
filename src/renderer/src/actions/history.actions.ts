import { unwrap } from '@/services/library.service'
import { useHistoryStore } from '@/stores/history.store'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore } from '@/stores/modal.store'
import { useRequestStore } from '@/stores/request.store'
import { guardUnsaved } from './library.actions'

const api = () => window.apiPilot.history
const workspaceId = () => useLibraryStore.getState().library!.workspaceId
const fail = (error: unknown): void =>
  useModalStore.getState().open({ type: 'error', message: (error as Error).message })

/**
 * Loads an old request as an unsaved draft, so saving never overwrites a saved request with
 * an older version by accident.
 */
function load(id: string, then?: () => void): void {
  guardUnsaved(() => {
    void (async () => {
      try {
        const { draft } = await unwrap(api().get(id))
        useRequestStore.getState().replace(draft, null, { clean: true })
        then?.()
      } catch (error) {
        fail(error)
      }
    })()
  })
}

export const openHistory = (id: string): void => load(id)

export const rerunHistory = (id: string): void =>
  load(id, () => void useRequestStore.getState().send())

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
