import { z } from 'zod'
import type { RequestDraft, HttpMethod } from './request'
import type { RequestErrorCode } from './response'

const id = z.string().min(1).max(100)

export const listHistorySchema = z.object({ workspaceId: id })
export const clearHistorySchema = z.object({ workspaceId: id })
export const historyEntrySchema = z.object({ id })

export interface HistoryEntry {
  id: string
  method: HttpMethod
  /** As sent, with secret variables and URL passwords masked. */
  url: string
  /** Null when no response arrived; see `error`. */
  status: number | null
  durationMs: number
  error: RequestErrorCode | null
  /** ISO 8601, UTC. */
  executedAt: string
}
export type HistoryDetail = HistoryEntry & { draft: RequestDraft }
