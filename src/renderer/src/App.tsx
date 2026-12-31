import { useEffect } from 'react'
import { loadLibrary } from '@/actions/library.actions'
import { Modals } from '@/components/dialogs/Modals'
import { AppShell } from '@/components/layout/AppShell'
import { CommandPalette } from '@/components/search/CommandPalette'
import { SettingsDialog } from '@/components/settings/SettingsDialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useGlobalShortcuts } from '@/hooks/useGlobalShortcuts'
import { isDirty, useRequestStore } from '@/stores/request.store'

export default function App() {
  useGlobalShortcuts()

  useEffect(() => {
    void loadLibrary()
    // Main turns this into a "discard changes?" prompt when the window closes.
    const warn = (event: BeforeUnloadEvent): void => {
      if (isDirty(useRequestStore.getState())) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return (
    <TooltipProvider delayDuration={400}>
      <AppShell />
      <CommandPalette />
      <SettingsDialog />
      <Modals />
    </TooltipProvider>
  )
}
