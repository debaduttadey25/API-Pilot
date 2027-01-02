import type { Library } from '@shared/library'
import { create } from 'zustand'
import { libraryApi, unwrap } from '@/services/library.service'
import { useEnvironmentStore } from './environment.store'
import { useHistoryStore } from './history.store'
import { useUiStore } from './ui.store'

interface LibraryState {
  library: Library | null
  load: (workspaceId?: string) => Promise<Library>
}

export const useLibraryStore = create<LibraryState>()((set) => ({
  library: null,
  load: async (workspaceId = useUiStore.getState().workspaceId ?? undefined) => {
    const library = await unwrap(libraryApi().load(workspaceId))
    await useEnvironmentStore.getState().load(library.workspaceId)
    await useHistoryStore.getState().load(library.workspaceId)
    useUiStore.getState().setWorkspaceId(library.workspaceId)
    set({ library })
    return library
  }
}))
