import { z } from 'zod'
import { requestDraftSchema, type RequestDraft } from './request'

const id = z.string().min(1).max(100)
const name = z.string().trim().min(1).max(120)

export const loadLibrarySchema = z.object({ workspaceId: id.optional() })

export const createNodeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('workspace'), name }),
  z.object({ kind: z.literal('collection'), workspaceId: id, name }),
  z.object({ kind: z.literal('folder'), collectionId: id, parentId: id.nullable(), name }),
  z.object({ kind: z.literal('environment'), workspaceId: id, name })
])
export type CreateNodeInput = z.infer<typeof createNodeSchema>

const nodeKind = z.enum(['workspace', 'collection', 'folder', 'request', 'environment'])
export type NodeKind = z.infer<typeof nodeKind>

export const renameNodeSchema = z.object({ kind: nodeKind, id, name })
export const deleteNodeSchema = z.object({ kind: nodeKind, id })

const location = { collectionId: id, folderId: id.nullable() }

export const getRequestSchema = z.object({ id })
export const createRequestSchema = z.object({ ...location, name, draft: requestDraftSchema })
export type CreateRequestInput = z.infer<typeof createRequestSchema>
export const updateRequestSchema = z.object({ id, draft: requestDraftSchema })
export const moveRequestSchema = z.object({ id, ...location })

export interface Workspace {
  id: string
  name: string
}
export interface Collection {
  id: string
  name: string
}
export interface Folder {
  id: string
  collectionId: string
  parentId: string | null
  name: string
}
export interface RequestSummary {
  id: string
  collectionId: string
  folderId: string | null
  name: string
  method: RequestDraft['method']
  url: string
}
export interface Library {
  workspaces: Workspace[]
  workspaceId: string
  collections: Collection[]
  folders: Folder[]
  requests: RequestSummary[]
}
export type SavedRequest = RequestSummary & { draft: RequestDraft }
