import type { DatabaseSync } from 'node:sqlite'
import type { SendResult } from '../../shared/response'
import type { PutTabInput, RestoredTab, Session, TabLayout } from '../../shared/session'
import { transaction } from '../database/connection'
import type { DraftStorage } from './drafts'
import type { ReceivedBody } from './request.service'
import type { SecretCodec } from './secrets'

/** Where the responses of recent sends are held until a tab claims them. */
export interface Responses {
  result: (requestId: string) => SendResult | undefined
  received: (requestId: string) => ReceivedBody | undefined
  /** Makes a restored response downloadable again. */
  keep: (requestId: string, body: ReceivedBody) => void
}

interface StoredTab {
  saved: PutTabInput['saved']
  historyId: string | null
  dirty: boolean
  draft: string
}
interface StoredResponse {
  result: SendResult
  body: { data: string; fileName: string } | null
}
interface Row {
  id: string
  workspaceId: string
  active: number
  data: string
  resultId: string | null
  response: string | null
}

/** Open tabs and their responses, so closing the app loses nothing. All of it is encrypted. */
export function createSessionService(
  db: DatabaseSync,
  codec: SecretCodec,
  drafts: DraftStorage,
  responses: Responses
) {
  async function seal(resultId: string): Promise<string | null> {
    const result = responses.result(resultId)
    if (!result) return null
    const body = responses.received(resultId)
    const stored: StoredResponse = {
      result,
      body: body ? { data: body.data.toString('base64'), fileName: body.fileName } : null
    }
    return codec.encrypt(JSON.stringify(stored))
  }

  return {
    async put(tab: PutTabInput): Promise<void> {
      const stored: StoredTab = {
        saved: tab.saved,
        historyId: tab.historyId,
        dirty: tab.dirty,
        draft: await drafts.serialize(tab.draft)
      }
      const data = await codec.encrypt(JSON.stringify(stored))
      const before = db
        .prepare('SELECT result_id AS resultId, response FROM open_tabs WHERE id = ?')
        .get(tab.id) as Pick<Row, 'resultId' | 'response'> | undefined
      // The response is large, so it is only written again when it changes.
      const unchanged = tab.resultId !== null && before?.resultId === tab.resultId
      const response = unchanged ? before.response : tab.resultId && (await seal(tab.resultId))
      // A workspace deleted in the meantime takes no tabs with it.
      db.prepare(
        `INSERT INTO open_tabs (id, workspace_id, data, result_id, response)
         SELECT ?, id, ?, ?, ? FROM workspaces WHERE id = ?
         ON CONFLICT (id) DO UPDATE SET
           data = excluded.data, result_id = excluded.result_id, response = excluded.response`
      ).run(tab.id, data, response ? tab.resultId : null, response ?? null, tab.workspaceId)
    },

    /** Records which tabs are open, in what order. Tabs not listed have been closed. */
    layout({ order, activeId }: TabLayout): void {
      const position = new Map(order.map((id, index) => [id, index]))
      transaction(db, () => {
        for (const row of db.prepare('SELECT id FROM open_tabs').all() as { id: string }[]) {
          const at = position.get(row.id)
          if (at === undefined) db.prepare('DELETE FROM open_tabs WHERE id = ?').run(row.id)
          else {
            db.prepare('UPDATE open_tabs SET position = ?, active = ? WHERE id = ?').run(
              at,
              row.id === activeId ? 1 : 0,
              row.id
            )
          }
        }
      })
    },

    async load(): Promise<Session> {
      const rows = db
        .prepare(
          `SELECT id, workspace_id AS workspaceId, active, data, result_id AS resultId, response
           FROM open_tabs ORDER BY position, rowid`
        )
        .all() as unknown as Row[]
      const tabs: RestoredTab[] = []
      for (const row of rows) {
        try {
          const stored = JSON.parse(await codec.decrypt(row.data)) as StoredTab
          let result: SendResult | null = null
          if (row.resultId && row.response) {
            const kept = JSON.parse(await codec.decrypt(row.response)) as StoredResponse
            result = kept.result
            if (kept.body) {
              const data = Buffer.from(kept.body.data, 'base64')
              responses.keep(row.resultId, { data, fileName: kept.body.fileName })
            }
          }
          tabs.push({
            ...stored,
            id: row.id,
            workspaceId: row.workspaceId,
            draft: await drafts.deserialize(stored.draft),
            resultId: result ? row.resultId : null,
            result
          })
        } catch {
          // Unreadable here, for example a database copied from another account.
        }
      }
      return { tabs, activeId: rows.find((r) => r.active)?.id ?? null }
    }
  }
}

export type SessionService = ReturnType<typeof createSessionService>
