import { parseCurl } from '@shared/curl'
import { unwrap } from '@/services/library.service'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore } from '@/stores/modal.store'
import { useRequestStore } from '@/stores/request.store'
import { guardUnsaved } from './library.actions'

const modal = () => useModalStore.getState()
const fail = (error: unknown): void =>
  modal().open({ type: 'error', message: (error as Error).message })

export const openImport = (): void => modal().open({ type: 'import' })
export const openExport = (collectionId: string, name: string): void =>
  modal().open({ type: 'export', collectionId, name })
export const openCurl = (): void => modal().open({ type: 'curl' })

/** Replaces the editor with what the command describes, as a new unsaved request. */
export function importCurl(command: string): void {
  let parsed: ReturnType<typeof parseCurl>
  try {
    parsed = parseCurl(command)
  } catch (error) {
    fail(error)
    return
  }
  guardUnsaved(() => {
    useRequestStore.getState().replace(parsed.draft, null)
    if (parsed.warnings.length) {
      modal().open({ type: 'notice', title: 'Imported from cURL', messages: parsed.warnings })
    }
  })
}

export async function importPostman(includeScripts: boolean): Promise<void> {
  try {
    const { workspaceId } = useLibraryStore.getState().library!
    const summary = await unwrap(window.apiPilot.collections.import(workspaceId, includeScripts))
    if (!summary) return
    await useLibraryStore.getState().load()
    const count = `${summary.requests} request${summary.requests === 1 ? '' : 's'}`
    modal().open({
      type: 'notice',
      title: `Imported "${summary.name}"`,
      messages: [
        `Added ${count}.`,
        ...(summary.environment
          ? [`Its variables are in the environment "${summary.environment}". Select it to use them.`]
          : []),
        ...summary.warnings
      ]
    })
  } catch (error) {
    fail(error)
  }
}

export async function exportCollection(collectionId: string, includeSecrets: boolean): Promise<void> {
  try {
    await unwrap(window.apiPilot.collections.export(collectionId, includeSecrets))
  } catch (error) {
    fail(error)
  }
}
