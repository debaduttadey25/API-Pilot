import { Search, Send, Settings } from 'lucide-react'
import { IconButton } from '@/components/IconButton'
import { EnvironmentSelector } from '@/components/layout/EnvironmentSelector'
import { WorkspaceSelector } from '@/components/layout/WorkspaceSelector'
import { Button } from '@/components/ui/button'
import { SEARCH_SHORTCUT } from '@/lib/commands'
import { formatShortcut } from '@/lib/shortcuts'
import { useUiStore } from '@/stores/ui.store'

export function TitleBar() {
  const setDialog = useUiStore((state) => state.setDialog)

  return (
    // The padding tracks the width of the native window controls.
    <header className="app-drag flex h-11 shrink-0 items-center border-b bg-card pr-[calc(100vw-env(titlebar-area-width,100vw)+0.5rem)] pl-3">
      <div className="flex flex-1 items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Send className="size-3.5" aria-hidden />
        </span>
        <span className="font-semibold tracking-tight">API Pilot</span>
        <WorkspaceSelector />
      </div>

      <Button
        variant="outline"
        size="sm"
        className="app-no-drag w-80 justify-start gap-2 text-xs font-normal text-muted-foreground"
        onClick={() => setDialog('search')}
      >
        <Search aria-hidden />
        Search
        <kbd className="ml-auto font-mono">{formatShortcut(SEARCH_SHORTCUT)}</kbd>
      </Button>

      <div className="flex flex-1 items-center justify-end">
        <EnvironmentSelector />
        <IconButton
          label="Settings"
          className="app-no-drag size-8"
          onClick={() => setDialog('settings')}
        >
          <Settings />
        </IconButton>
      </div>
    </header>
  )
}
