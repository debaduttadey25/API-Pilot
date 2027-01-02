import { effectiveVariables, type Environments, type VariableValue } from '@shared/variables'
import { useMemo } from 'react'
import { create } from 'zustand'
import { unwrap } from '@/services/library.service'
import { useUiStore } from './ui.store'

interface EnvironmentState {
  data: Environments | null
  load: (workspaceId: string) => Promise<void>
}

export const useEnvironmentStore = create<EnvironmentState>()((set) => ({
  data: null,
  load: async (workspaceId) =>
    set({ data: await unwrap(window.apiPilot.environments.load(workspaceId)) })
}))

/** The selected environment of the current workspace, or null. */
export function useActiveEnvironment() {
  const activeId = useUiStore((s) => s.activeEnvironments[s.workspaceId ?? ''])
  return useEnvironmentStore((s) => s.data?.environments.find((e) => e.id === activeId) ?? null)
}

export function useVariables(): Map<string, VariableValue> {
  const data = useEnvironmentStore((s) => s.data)
  const active = useActiveEnvironment()
  return useMemo(
    () => (data ? effectiveVariables(data, active?.id ?? null) : new Map()),
    [data, active]
  )
}
