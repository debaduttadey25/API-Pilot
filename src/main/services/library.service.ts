import type { DatabaseSync } from 'node:sqlite'
import type {
  Collection,
  CreateNodeInput,
  CreateRequestInput,
  Folder,
  Library,
  NodeKind,
  RequestSummary,
  SavedRequest,
  Workspace
} from '../../shared/library'
import type { MultipartField, RequestDraft } from '../../shared/request'
import { transaction } from '../database/connection'
import { UserError } from '../errors'
import { mapSecrets, type SecretCodec } from './secrets'

/** Keeps upload paths in main: they are stored on disk but never sent to the renderer. */
export interface FileRegistry {
  pathFor: (token: string) => string | undefined
  register: (path: string) => string | undefined
}

type StoredField = Omit<MultipartField, 'fileToken'> & { filePath?: string }

const TABLES: Record<NodeKind, string> = {
  workspace: 'workspaces',
  collection: 'collections',
  folder: 'folders',
  request: 'requests',
  environment: 'environments'
}
const SUMMARY =
  'r.id, r.collection_id AS collectionId, r.folder_id AS folderId, r.name, r.method, r.url'
const DEFAULT_WORKSPACE = 'My Workspace'

/** Only environment names must be unique, so this is the one constraint a name can break. */
function uniqueName(write: () => void): void {
  try {
    write()
  } catch (error) {
    if ((error as Error).message.includes('UNIQUE constraint failed: environments')) {
      throw new UserError('An environment with that name already exists.')
    }
    throw error
  }
}

export function createLibraryService(db: DatabaseSync, codec: SecretCodec, files: FileRegistry) {
  const all = <T>(sql: string, ...params: string[]): T[] =>
    db.prepare(sql).all(...params) as unknown as T[]
  const one = <T>(sql: string, ...params: string[]): T | undefined =>
    db.prepare(sql).get(...params) as unknown as T | undefined

  const insert = (table: string, values: Record<string, string | null>): void => {
    const columns = Object.keys(values)
    db.prepare(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
    ).run(...Object.values(values))
  }

  const update = (table: string, id: string, values: Record<string, string | null>): void => {
    const assignments = Object.keys(values).map((column) => `${column} = ?`)
    const { changes } = db
      .prepare(
        `UPDATE ${table} SET ${assignments.join(', ')},
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
      )
      .run(...Object.values(values), id)
    if (!changes) throw new UserError('That item no longer exists.')
  }

  function assertLocation(collectionId: string, folderId: string | null): void {
    if (!one('SELECT 1 FROM collections WHERE id = ?', collectionId)) {
      throw new UserError('That collection no longer exists.')
    }
    if (
      folderId &&
      !one('SELECT 1 FROM folders WHERE id = ? AND collection_id = ?', folderId, collectionId)
    ) {
      throw new UserError('That folder no longer exists.')
    }
  }

  async function serialize(draft: RequestDraft): Promise<string> {
    const sealed = await mapSecrets(draft, codec.encrypt)
    const multipart = sealed.body.multipart.map(({ fileToken, ...field }): StoredField => ({
      ...field,
      filePath: fileToken ? files.pathFor(fileToken) : undefined
    }))
    return JSON.stringify({ ...sealed, body: { ...sealed.body, multipart } })
  }

  async function deserialize(data: string): Promise<RequestDraft> {
    const stored = JSON.parse(data) as RequestDraft
    const multipart = (stored.body.multipart as StoredField[]).map(
      ({ filePath, ...field }): MultipartField => ({
        ...field,
        fileToken: filePath ? files.register(filePath) : undefined
      })
    )
    return mapSecrets({ ...stored, body: { ...stored.body, multipart } }, codec.decrypt)
  }

  function workspaces(): Workspace[] {
    const query = 'SELECT id, name FROM workspaces ORDER BY created_at, rowid'
    const found = all<Workspace>(query)
    if (found.length) return found
    insert('workspaces', { id: crypto.randomUUID(), name: DEFAULT_WORKSPACE })
    return all<Workspace>(query)
  }

  return {
    load(workspaceId?: string): Library {
      const list = workspaces()
      const current = list.find((w) => w.id === workspaceId) ?? list[0]!
      return {
        workspaces: list,
        workspaceId: current.id,
        collections: all<Collection>(
          'SELECT id, name FROM collections WHERE workspace_id = ? ORDER BY name COLLATE NOCASE',
          current.id
        ),
        folders: all<Folder>(
          `SELECT f.id, f.collection_id AS collectionId, f.parent_id AS parentId, f.name
           FROM folders f JOIN collections c ON c.id = f.collection_id
           WHERE c.workspace_id = ? ORDER BY f.name COLLATE NOCASE`,
          current.id
        ),
        requests: all<RequestSummary>(
          `SELECT ${SUMMARY} FROM requests r JOIN collections c ON c.id = r.collection_id
           WHERE c.workspace_id = ? ORDER BY r.name COLLATE NOCASE`,
          current.id
        )
      }
    },

    createNode(input: CreateNodeInput): string {
      const id = crypto.randomUUID()
      switch (input.kind) {
        case 'workspace':
          insert('workspaces', { id, name: input.name })
          break
        case 'collection':
          insert('collections', { id, workspace_id: input.workspaceId, name: input.name })
          break
        case 'folder':
          assertLocation(input.collectionId, input.parentId)
          insert('folders', {
            id,
            collection_id: input.collectionId,
            parent_id: input.parentId,
            name: input.name
          })
          break
        case 'environment':
          uniqueName(() =>
            insert('environments', { id, workspace_id: input.workspaceId, name: input.name })
          )
      }
      return id
    },

    rename(kind: NodeKind, id: string, name: string): void {
      uniqueName(() => update(TABLES[kind], id, { name }))
    },

    remove(kind: NodeKind, id: string): void {
      transaction(db, () => {
        if (kind === 'workspace' && workspaces().length === 1) {
          throw new UserError('You need at least one workspace.')
        }
        // Foreign keys cascade to everything inside.
        db.prepare(`DELETE FROM ${TABLES[kind]} WHERE id = ?`).run(id)
      })
    },

    async getRequest(id: string): Promise<SavedRequest> {
      const row = one<RequestSummary & { data: string }>(
        `SELECT ${SUMMARY}, r.data FROM requests r WHERE r.id = ?`,
        id
      )
      if (!row) throw new UserError('That request no longer exists.')
      const { data, ...summary } = row
      return { ...summary, draft: await deserialize(data) }
    },

    async createRequest({ collectionId, folderId, name, draft }: CreateRequestInput) {
      const data = await serialize(draft)
      // Checked after the await, so nothing can be deleted between the check and the insert.
      assertLocation(collectionId, folderId)
      const id = crypto.randomUUID()
      insert('requests', {
        id,
        collection_id: collectionId,
        folder_id: folderId,
        name,
        method: draft.method,
        url: draft.url,
        data
      })
      return id
    },

    async updateRequest(id: string, draft: RequestDraft): Promise<void> {
      const data = await serialize(draft)
      update('requests', id, { method: draft.method, url: draft.url, data })
    },

    moveRequest(id: string, collectionId: string, folderId: string | null): void {
      assertLocation(collectionId, folderId)
      update('requests', id, { collection_id: collectionId, folder_id: folderId })
    }
  }
}

export type LibraryService = ReturnType<typeof createLibraryService>
