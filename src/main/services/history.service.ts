import type { DatabaseSync } from 'node:sqlite'
import type { HistoryDetail, HistoryEntry } from '../../shared/history'
import type { RequestDraft } from '../../shared/request'
import type { RequestErrorCode } from '../../shared/response'
import { UserError } from '../errors'
import type { DraftStorage } from './drafts'

/** Per workspace. Older entries are pruned so the database does not grow without limit. */
export const HISTORY_LIMIT = 500

export interface Execution {
  workspaceId: string
  savedId: string | null
  method: string
  url: string
  status: number | null
  durationMs: number
  error: RequestErrorCode | null
  /** As written, before scripts and variables, so running it again behaves the same way. */
  draft: RequestDraft
}

type Row = Omit<HistoryEntry, 'error'> & { data: string }
interface StoredData {
  draft: string
  error: RequestErrorCode | null
}

const SAME = 'workspace_id = ? AND method = ? AND url = ?'

const COLUMNS =
  'id, method, url, status, duration_ms AS durationMs, executed_at AS executedAt, data'

export function createHistoryService(db: DatabaseSync, drafts: DraftStorage) {
  const entry = ({ data, ...row }: Row): HistoryEntry => ({
    ...row,
    error: (JSON.parse(data) as StoredData).error
  })

  return {
    async record(run: Execution): Promise<void> {
      const data: StoredData = { draft: await drafts.serialize(run.draft), error: run.error }
      // One entry per method and URL: sending again replaces it and moves it to the top.
      const same = [run.workspaceId, run.method, run.url] as const
      const before = db
        .prepare(
          `SELECT id FROM request_history WHERE ${SAME}
           ORDER BY executed_at DESC, rowid DESC LIMIT 1`
        )
        .get(...same) as { id: string } | undefined
      db.prepare(`DELETE FROM request_history WHERE ${SAME}`).run(...same)
      db.prepare(
        `INSERT INTO request_history
           (id, workspace_id, request_id, method, url, status, duration_ms, data)
         VALUES (?, ?, (SELECT id FROM requests WHERE id = ?), ?, ?, ?, ?, ?)`
      ).run(
        before?.id ?? crypto.randomUUID(),
        run.workspaceId,
        run.savedId,
        run.method,
        run.url,
        run.status,
        run.durationMs,
        JSON.stringify(data)
      )
      db.prepare(
        `DELETE FROM request_history WHERE workspace_id = ? AND rowid NOT IN (
           SELECT rowid FROM request_history WHERE workspace_id = ?
           ORDER BY executed_at DESC, rowid DESC LIMIT ${HISTORY_LIMIT})`
      ).run(run.workspaceId, run.workspaceId)
    },

    list(workspaceId: string): HistoryEntry[] {
      const rows = db
        .prepare(
          `SELECT ${COLUMNS} FROM request_history WHERE workspace_id = ?
           ORDER BY executed_at DESC, rowid DESC`
        )
        .all(workspaceId) as unknown as Row[]
      // Histories recorded before repeats were merged may still hold several.
      const seen = new Set<string>()
      return rows
        .filter(({ method, url }) => {
          const key = `${method} ${url}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        .map(entry)
    },

    async get(id: string): Promise<HistoryDetail> {
      const row = db.prepare(`SELECT ${COLUMNS} FROM request_history WHERE id = ?`).get(id) as
        | Row
        | undefined
      if (!row) throw new UserError('That history entry no longer exists.')
      const stored = JSON.parse(row.data) as StoredData
      return { ...entry(row), draft: await drafts.deserialize(stored.draft) }
    },

    remove(id: string): void {
      // Including older repeats, which would otherwise surface in its place.
      db.prepare(
        `DELETE FROM request_history WHERE (workspace_id, method, url) =
           (SELECT workspace_id, method, url FROM request_history WHERE id = ?)`
      ).run(id)
    },

    clear(workspaceId: string): void {
      db.prepare('DELETE FROM request_history WHERE workspace_id = ?').run(workspaceId)
    }
  }
}

export type HistoryService = ReturnType<typeof createHistoryService>
