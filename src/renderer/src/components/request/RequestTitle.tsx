import { useLibraryStore } from '@/stores/library.store'
import { isDirty, useRequestStore } from '@/stores/request.store'

export function RequestTitle() {
  const saved = useRequestStore((s) => s.saved)
  const dirty = useRequestStore(isDirty)
  // The tree is the source of truth for names, since a request can be renamed there.
  const current = useLibraryStore((s) => s.library?.requests.find((r) => r.id === saved?.id))

  return (
    <h2 className="flex min-w-0 items-center gap-2 text-xs font-semibold text-muted-foreground">
      <span className="truncate">{current?.name ?? saved?.name ?? 'Unsaved request'}</span>
      {dirty && (
        <span role="img" aria-label="Unsaved changes" className="size-1.5 shrink-0 rounded-full bg-warning" />
      )}
    </h2>
  )
}
