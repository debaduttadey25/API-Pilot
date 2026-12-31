import { useEffect } from 'react'
import { useAppStore } from '@/stores/app.store'

/** Phase 1 screen: shows that the secure bridge works. Replaced by the workspace in Phase 2. */
export function StartupPage() {
  const { info, error, load } = useAppStore()

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="flex h-full items-center justify-center p-6">
      <section className="w-full max-w-sm rounded-lg border bg-card p-5">
        <h1 className="text-base font-semibold">Runtime</h1>
        {error && <p className="mt-3 text-destructive">{error}</p>}
        {info && (
          <dl className="mt-3 grid grid-cols-2 gap-y-2 font-mono text-xs">
            <dt className="text-muted-foreground">Version</dt>
            <dd>{info.version}</dd>
            <dt className="text-muted-foreground">Electron</dt>
            <dd>{info.versions.electron}</dd>
            <dt className="text-muted-foreground">Chromium</dt>
            <dd>{info.versions.chrome}</dd>
            <dt className="text-muted-foreground">Node (main)</dt>
            <dd>{info.versions.node}</dd>
          </dl>
        )}
      </section>
    </div>
  )
}
