import { clearHistorySchema, historyEntrySchema, listHistorySchema } from '../../shared/history'
import { IpcChannel } from '../../shared/ipc'
import type { HistoryService } from '../services/history.service'
import { handle } from './handle'

export function registerHistoryIpc(
  trusted: (url: string) => boolean,
  history: HistoryService
): void {
  handle(IpcChannel.HistoryList, listHistorySchema, trusted, ({ workspaceId }) =>
    history.list(workspaceId)
  )
  handle(IpcChannel.HistoryGet, historyEntrySchema, trusted, ({ id }) => history.get(id))
  handle(IpcChannel.HistoryDelete, historyEntrySchema, trusted, ({ id }) => history.remove(id))
  handle(IpcChannel.HistoryClear, clearHistorySchema, trusted, ({ workspaceId }) =>
    history.clear(workspaceId)
  )
}
