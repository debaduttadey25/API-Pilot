import type { HistoryEntry } from '@shared/history'
import { create } from 'zustand'
import { unwrap } from '@/services/library.service'

interface HistoryState {
  entries: HistoryEntry[]
  load: (workspaceId: string) => Promise<void>
}

export const useHistoryStore = create<HistoryState>()((set) => ({
  entries: [],
  load: async (workspaceId) =>
    set({ entries: await unwrap(window.apiPilot.history.list(workspaceId)) })
}))
