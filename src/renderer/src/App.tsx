import { AppShell } from '@/components/layout/AppShell'
import { CommandPalette } from '@/components/search/CommandPalette'
import { SettingsDialog } from '@/components/settings/SettingsDialog'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useGlobalShortcuts } from '@/hooks/useGlobalShortcuts'

export default function App() {
  useGlobalShortcuts()

  return (
    <TooltipProvider delayDuration={400}>
      <AppShell />
      <CommandPalette />
      <SettingsDialog />
    </TooltipProvider>
  )
}
