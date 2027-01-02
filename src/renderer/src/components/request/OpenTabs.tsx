import { LoaderCircle, Plus, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { closeTab } from '@/actions/tab.actions'
import { IconButton } from '@/components/IconButton'
import { METHOD_COLOR } from '@/lib/method'
import { tabTitle } from '@/lib/tabs'
import { cn } from '@/lib/utils'
import { useLibraryStore } from '@/stores/library.store'
import { findTab, isDirty, useRequestStore } from '@/stores/request.store'

function Tab({ tabId }: { tabId: string }) {
  const active = useRequestStore((s) => s.id === tabId)
  // Only what the tab shows, so typing in the URL does not redraw every tab.
  const view = useRequestStore(
    useShallow((s) => {
      const tab = findTab(s, tabId)!
      return {
        method: tab.draft.method,
        url: tab.draft.url,
        savedId: tab.saved?.id,
        savedName: tab.saved?.name,
        dirty: isDirty(tab),
        sending: tab.requestId !== null
      }
    })
  )
  // The tree is the source of truth for names, since a request can be renamed there.
  const renamed = useLibraryStore((s) => s.library?.requests.find((r) => r.id === view.savedId)?.name)
  const title = tabTitle(renamed ?? view.savedName, view.url)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  return (
    <div
      ref={ref}
      className={cn(
        'group flex h-full max-w-52 shrink-0 items-center gap-1 border-r pr-1 text-xs',
        active ? 'bg-background shadow-[inset_0_2px_0_var(--primary)]' : 'text-muted-foreground hover:bg-accent'
      )}
      // Middle click closes, as in a browser.
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => e.button === 1 && closeTab(tabId)}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        title={view.url || title}
        className="flex h-full min-w-0 items-center gap-1.5 pl-3"
        onClick={() => useRequestStore.getState().activate(tabId)}
      >
        <span className={cn('shrink-0 font-mono text-[10px] font-semibold', METHOD_COLOR[view.method])}>
          {view.method}
        </span>
        <span className="truncate">{title}</span>
        {view.sending && <LoaderCircle className="size-3 shrink-0 animate-spin" aria-label="Sending" />}
        {view.dirty && (
          <span role="img" aria-label="Unsaved" className="size-1.5 shrink-0 rounded-full bg-warning" />
        )}
      </button>
      <IconButton
        label={`Close ${title}`}
        className="size-5 shrink-0 opacity-60 hover:opacity-100"
        onClick={() => closeTab(tabId)}
      >
        <X />
      </IconButton>
    </div>
  )
}

/** One tab per open request, each keeping its own edits and response. */
export function OpenTabs() {
  const ids = useRequestStore(
    useShallow((s) => s.order.filter((id) => findTab(s, id)!.workspaceId === s.workspaceId))
  )
  return (
    <div className="flex h-9 shrink-0 items-center border-b bg-card">
      <div role="tablist" aria-label="Open requests" className="flex h-full min-w-0 overflow-x-auto overflow-y-hidden">
        {ids.map((id) => (
          <Tab key={id} tabId={id} />
        ))}
      </div>
      <IconButton label="New tab" className="mx-1 size-7 shrink-0" onClick={() => useRequestStore.getState().newTab()}>
        <Plus />
      </IconButton>
    </div>
  )
}
