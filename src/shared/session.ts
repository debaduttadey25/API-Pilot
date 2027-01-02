import { z } from 'zod'
import { requestDraftSchema, type RequestDraft } from './request'
import type { SendResult } from './response'

const id = z.string().min(1).max(100)

/** An open tab as the renderer hands it over to be kept. */
export const putTabSchema = z.object({
  id,
  workspaceId: id,
  saved: z.object({ id, name: z.string().max(1000) }).nullable(),
  historyId: id.nullable(),
  dirty: z.boolean(),
  draft: requestDraftSchema,
  /** The send whose response is on screen. Main already holds the response itself. */
  resultId: id.nullable()
})
export type PutTabInput = z.infer<typeof putTabSchema>

export const tabLayoutSchema = z.object({
  order: z.array(id).max(1000),
  activeId: id
})
export type TabLayout = z.infer<typeof tabLayoutSchema>

export type RestoredTab = Omit<PutTabInput, 'draft'> & {
  draft: RequestDraft
  result: SendResult | null
}

export interface Session {
  tabs: RestoredTab[]
  activeId: string | null
}
