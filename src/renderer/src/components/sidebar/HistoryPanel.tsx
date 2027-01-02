import { HTTP_METHODS } from '@shared/request'
import type { HistoryEntry } from '@shared/history'
import { FolderPlus, History, Play, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { clearHistory, deleteHistory, openHistory, rerunHistory, saveHistory } from '@/actions/history.actions'
import { EmptyState } from '@/components/EmptyState'
import { IconButton } from '@/components/IconButton'
import { OptionSelect } from '@/components/request/OptionSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDuration, statusTone } from '@/lib/format'
import { dayLabel, filterHistory } from '@/lib/history'
import { METHOD_COLOR } from '@/lib/method'
import { cn } from '@/lib/utils'
import { useHistoryStore } from '@/stores/history.store'

/** Drawing all 500 rows at once makes typing in the search box lag. */
const PAGE = 100

const TONE = {
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  neutral: 'text-muted-foreground'
}

function Row({ entry }: { entry: HistoryEntry }) {
  const time = new Date(entry.executedAt).toLocaleTimeString()
  return (
    <li className="group relative flex items-center rounded-md hover:bg-accent">
      <button type="button" className="min-w-0 flex-1 px-2 py-1 text-left" title={entry.url} onClick={() => openHistory(entry.id)}>
        <div className="flex items-center gap-2">
          <span className={cn('w-10 shrink-0 font-mono text-[10px] font-semibold', METHOD_COLOR[entry.method])}>
            {entry.method}
          </span>
          <span className="truncate font-mono text-xs">{entry.url}</span>
        </div>
        <div className="flex items-center gap-2 pl-12 text-[11px] text-muted-foreground">
          <span className={cn('font-mono font-semibold', entry.status ? TONE[statusTone(entry.status)] : TONE.destructive)}>
            {entry.status ?? entry.error}
          </span>
          <span>{formatDuration(entry.durationMs)}</span>
          <span className="ml-auto">{time}</span>
        </div>
      </button>
      {/* Laid over the row, so the address keeps the full width until the pointer is there. */}
      <div className="pointer-events-none absolute right-1 bottom-0.5 flex rounded-md bg-accent opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
        <IconButton label="Run again" side="right" className="size-6" onClick={() => rerunHistory(entry.id)}>
          <Play />
        </IconButton>
        <IconButton label="Save to collection" side="right" className="size-6" onClick={() => saveHistory(entry.id)}>
          <FolderPlus />
        </IconButton>
        <IconButton label="Delete entry" side="right" className="size-6" onClick={() => void deleteHistory(entry.id)}>
          <X />
        </IconButton>
      </div>
    </li>
  )
}

export function HistoryPanel() {
  const entries = useHistoryStore((s) => s.entries)
  const [search, setSearch] = useState('')
  const [method, setMethod] = useState<HistoryEntry['method'] | 'all'>('all')
  const [limit, setLimit] = useState(PAGE)

  if (entries.length === 0) {
    return (
      <EmptyState icon={History} title="No history" description="Requests you send will be listed here." />
    )
  }

  const shown = filterHistory(entries, search, method)
  const days = new Map<string, HistoryEntry[]>()
  for (const entry of shown.slice(0, limit)) {
    const day = dayLabel(entry.executedAt)
    days.set(day, [...(days.get(day) ?? []), entry])
  }

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 space-y-1.5 p-2">
        <Input
          value={search}
          aria-label="Search history"
          placeholder="Search URL or status"
          className="h-7 text-xs"
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex items-center gap-1">
          <OptionSelect
            label="Filter by method"
            value={method}
            onChange={setMethod}
            options={[['all', 'All methods'], ...HTTP_METHODS.map((m) => [m, m] as const)]}
          />
          <IconButton label="Clear history" className="ml-auto size-7" onClick={clearHistory}>
            <Trash2 />
          </IconButton>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-1 pb-2">
        {shown.length === 0 && (
          <p className="p-3 text-center text-xs text-muted-foreground">Nothing matches.</p>
        )}
        {[...days].map(([day, list]) => (
          <section key={day} aria-label={day}>
            <h3 className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase">{day}</h3>
            <ul>
              {list.map((entry) => (
                <Row key={entry.id} entry={entry} />
              ))}
            </ul>
          </section>
        ))}
        {shown.length > limit && (
          <Button variant="ghost" size="sm" className="w-full text-xs" onClick={() => setLimit(limit + PAGE)}>
            Show more ({shown.length - limit} left)
          </Button>
        )}
      </div>
    </div>
  )
}
