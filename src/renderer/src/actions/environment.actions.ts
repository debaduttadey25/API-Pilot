import type { Variable } from '@shared/variables'
import { libraryApi, unwrap } from '@/services/library.service'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore } from '@/stores/modal.store'
import { useUiStore } from '@/stores/ui.store'

const modal = () => useModalStore.getState()
const workspaceId = () => useLibraryStore.getState().library!.workspaceId

export const selectEnvironment = (environmentId: string | null): void =>
  useUiStore.getState().setActiveEnvironment(workspaceId(), environmentId)

export const editVariables = (environmentId: string): void =>
  modal().open({ type: 'variables', environmentId })

async function report(task: () => Promise<void>): Promise<void> {
  try {
    await task()
    await useLibraryStore.getState().load()
  } catch (error) {
    modal().open({ type: 'error', message: (error as Error).message })
  }
}

export function newEnvironment(): void {
  modal().open({
    type: 'name',
    title: 'New environment',
    initial: 'Development',
    onSubmit: (name) =>
      void report(async () => {
        const id = await unwrap(
          libraryApi().create({ kind: 'environment', workspaceId: workspaceId(), name })
        )
        selectEnvironment(id)
      })
  })
}

export const saveVariables = (environmentId: string, variables: Variable[]): Promise<void> =>
  report(async () => {
    await unwrap(window.apiPilot.environments.saveVariables(environmentId, variables))
  })
