import type { AppInfo } from '@shared/ipc'
import { create } from 'zustand'
import { appService } from '@/services/app.service'

interface AppState {
  info: AppInfo | null
  error: string | null
  load: () => Promise<void>
}

export const useAppStore = create<AppState>()((set) => ({
  info: null,
  error: null,
  load: async () => {
    const result = await appService.getInfo()
    set(result.ok ? { info: result.data, error: null } : { error: result.error.message })
  }
}))
