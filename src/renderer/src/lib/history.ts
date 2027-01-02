import type { HistoryEntry } from '@shared/history'

export function filterHistory(
  entries: HistoryEntry[],
  search: string,
  method: HistoryEntry['method'] | 'all'
): HistoryEntry[] {
  const needle = search.trim().toLowerCase()
  return entries.filter(
    (e) =>
      (method === 'all' || e.method === method) &&
      (!needle || `${e.url} ${e.status ?? e.error ?? ''}`.toLowerCase().includes(needle))
  )
}

/** "Today", "Yesterday" or the date, in the computer's own time zone. */
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (date.toDateString() === now.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
