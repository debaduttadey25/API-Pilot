import { z } from 'zod'

const id = z.string().min(1).max(100)

export const importCollectionSchema = z.object({ workspaceId: id, includeScripts: z.boolean() })
export const exportCollectionSchema = z.object({ collectionId: id, includeSecrets: z.boolean() })

export interface ImportSummary {
  name: string
  requests: number
  /** The environment created for the file's variables, if it had any. */
  environment?: string
  warnings: string[]
}
