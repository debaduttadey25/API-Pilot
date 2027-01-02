import { useEffect } from 'react'
import { loadLibrary } from '@/actions/library.actions'
import { Modals } from '@/components/dialogs/Modals'
import { AppShell } from '@/components/layout/AppShell'
import { CommandPalette } from '@/components/search/CommandPalette'
import { SettingsDialog } from '@/components/settings/SettingsDialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useGlobalShortcuts } from '@/hooks/useGlobalShortcuts'
import { restoreSession, saveBeforeClose } from '@/lib/session'

export default function App() {
  useGlobalShortcuts()

  useEffect(() => {
    // Tabs come back first, so that loading the library keeps them.
    void restoreSession().then(loadLibrary)
    return saveBeforeClose()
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
