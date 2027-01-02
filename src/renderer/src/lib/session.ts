import { unwrap } from '@/services/library.service'
import { useModalStore } from '@/stores/modal.store'
import { allTabs, isDirty, type RequestTab, useRequestStore } from '@/stores/request.store'

const api = () => window.apiPilot.session
const DELAY_MS = 300

/** What was last written for each tab, so that only changed tabs are written again. */
const written = new Map<string, unknown[]>()
let writtenLayout = ''
let pending = false
let timer: ReturnType<typeof setTimeout> | undefined
let queue: Promise<void> = Promise.resolve()

const parts = (tab: RequestTab): unknown[] => [
  tab.workspaceId,
  tab.draft,
  tab.saved,
  tab.historyId,
  tab.baseline,
  tab.result && tab.resultId
]

async function write(): Promise<void> {
  clearTimeout(timer)
  pending = false
  const state = useRequestStore.getState()
  const tabs = allTabs(state).filter((t) => t.workspaceId !== null)
  for (const tab of tabs) {
    const now = parts(tab)
    const before = written.get(tab.id)
    if (before && now.every((part, i) => part === before[i])) continue
    await unwrap(
      api().put({
        id: tab.id,
        workspaceId: tab.workspaceId!,
        saved: tab.saved,
        historyId: tab.historyId,
        dirty: isDirty(tab),
        draft: tab.draft,
        resultId: tab.result ? tab.resultId : null
      })
    )
    written.set(tab.id, now)
  }
  const layout = { order: tabs.map((t) => t.id), activeId: state.id }
  if (JSON.stringify(layout) !== writtenLayout) {
    await unwrap(api().layout(layout))
    writtenLayout = JSON.stringify(layout)
  }
}

/** Writes anything outstanding. Calls run one after another. */
export function flushSession(): Promise<void> {
  const next = queue.then(write)
  queue = next.catch(() => {
    pending = true
  })
  return next
}

export const sessionPending = (): boolean => pending

const report = (): void =>
  useModalStore.getState().open({
    type: 'error',
    message: 'Your open tabs could not be saved. Save the requests you want to keep.'
  })

/**
 * Reopens the tabs from last time, then keeps them up to date. If they cannot be read,
 * nothing is written, so what is stored stays as it is.
 */
export async function restoreSession(): Promise<void> {
  try {
    useRequestStore.getState().restore(await unwrap(api().load()))
  } catch {
    useModalStore.getState().open({ type: 'error', message: 'Your open tabs could not be restored.' })
    return
  }
  useRequestStore.subscribe(() => {
    pending = true
    clearTimeout(timer)
    timer = setTimeout(() => void flushSession().catch(report), DELAY_MS)
  })
}

/** Holds the window open just long enough to write the last changes. */
export function saveBeforeClose(): () => void {
  let giveUp = false
  const onUnload = (event: BeforeUnloadEvent): void => {
    if (!pending || giveUp) return
    event.preventDefault()
    flushSession().then(
      () => window.close(),
      () => {
        // A second close goes through, so a broken disk cannot trap the user.
        giveUp = true
        report()
      }
    )
  }
  window.addEventListener('beforeunload', onUnload)
  return () => window.removeEventListener('beforeunload', onUnload)
}
