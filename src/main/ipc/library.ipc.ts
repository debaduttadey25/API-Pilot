import { IpcChannel } from '../../shared/ipc'
import {
  createNodeSchema,
  createRequestSchema,
  deleteNodeSchema,
  getRequestSchema,
  loadLibrarySchema,
  moveRequestSchema,
  renameNodeSchema,
  updateRequestSchema
} from '../../shared/library'
import type { LibraryService } from '../services/library.service'
import { handle } from './handle'

export function registerLibraryIpc(
  trusted: (url: string) => boolean,
  library: LibraryService
): void {
  handle(IpcChannel.LibraryLoad, loadLibrarySchema, trusted, ({ workspaceId }) =>
    library.load(workspaceId)
  )
  handle(IpcChannel.LibraryCreate, createNodeSchema, trusted, (input) => library.createNode(input))
  handle(IpcChannel.LibraryRename, renameNodeSchema, trusted, ({ kind, id, name }) =>
    library.rename(kind, id, name)
  )
  handle(IpcChannel.LibraryDelete, deleteNodeSchema, trusted, ({ kind, id }) =>
    library.remove(kind, id)
  )
  handle(IpcChannel.SavedGet, getRequestSchema, trusted, ({ id }) => library.getRequest(id))
  handle(IpcChannel.SavedCreate, createRequestSchema, trusted, (input) =>
    library.createRequest(input)
  )
  handle(IpcChannel.SavedUpdate, updateRequestSchema, trusted, ({ id, draft }) =>
    library.updateRequest(id, draft)
  )
  handle(IpcChannel.SavedMove, moveRequestSchema, trusted, ({ id, collectionId, folderId }) =>
    library.moveRequest(id, collectionId, folderId)
  )
}
