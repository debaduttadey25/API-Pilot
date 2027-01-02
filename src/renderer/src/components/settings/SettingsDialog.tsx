import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useAppStore } from '@/stores/app.store'
import { useUiStore } from '@/stores/ui.store'

export function SettingsDialog() {
  const open = useUiStore((state) => state.dialog === 'settings')
  const { setDialog, splitOrientation, toggleSplit, resetLayout } = useUiStore()
  const { info, error, load } = useAppStore()

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  return (
    <Dialog open={open} onOpenChange={(next) => setDialog(next ? 'settings' : null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Layout preferences are saved on this computer.</DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase">Layout</h3>
          <div className="flex items-center justify-between">
            <span>Request and response</span>
            <Button variant="outline" size="sm" onClick={toggleSplit}>
              {splitOrientation === 'vertical' ? 'Top and bottom' : 'Side by side'}
            </Button>
          </div>
          <div className="flex items-center justify-between">
            <span>Panel sizes</span>
            <Button variant="outline" size="sm" onClick={resetLayout}>
              Reset layout
            </Button>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase">About</h3>
          {error && <p className="text-destructive">{error}</p>}
          {info && (
            <dl className="grid grid-cols-2 gap-y-1 font-mono text-xs select-text">
              <dt className="text-muted-foreground">API Pilot</dt>
              <dd>{info.version}</dd>
              <dt className="text-muted-foreground">Electron</dt>
              <dd>{info.versions.electron}</dd>
              <dt className="text-muted-foreground">Chromium</dt>
              <dd>{info.versions.chrome}</dd>
              <dt className="text-muted-foreground">Node</dt>
              <dd>{info.versions.node}</dd>
            </dl>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}
