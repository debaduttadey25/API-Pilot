import type { DatabaseSync } from 'node:sqlite'
import { fromPostman, toPostman, type TransferNode } from '../../shared/postman'
import type { ImportSummary } from '../../shared/transfer'
import { transaction } from '../database/connection'
import { UserError } from '../errors'
import type { DraftStorage } from './drafts'
import type { EnvironmentService } from './environment.service'

type Prepared =
  | { kind: 'folder'; name: string; items: Prepared[] }
  | { kind: 'request'; name: string; method: string; url: string; data: string }

export function createTransferService(
  db: DatabaseSync,
  drafts: DraftStorage,
  environments: Pick<EnvironmentService, 'save'>
) {
  /** Encryption is asynchronous, so it all happens before the transaction opens. */
  const prepare = (nodes: TransferNode[]): Promise<Prepared[]> =>
    Promise.all(
      nodes.map(async (node): Promise<Prepared> =>
        node.kind === 'folder'
          ? { kind: 'folder', name: node.name, items: await prepare(node.items) }
          : {
              kind: 'request',
              name: node.name,
              method: node.draft.method,
              url: node.draft.url,
              data: await drafts.serialize(node.draft)
            }
      )
    )

  function insert(nodes: Prepared[], collectionId: string, folderId: string | null): number {
    let requests = 0
    for (const node of nodes) {
      const id = crypto.randomUUID()
      if (node.kind === 'folder') {
        db.prepare(
          'INSERT INTO folders (id, collection_id, parent_id, name) VALUES (?, ?, ?, ?)'
        ).run(id, collectionId, folderId, node.name)
        requests += insert(node.items, collectionId, id)
      } else {
        db.prepare(
          `INSERT INTO requests (id, collection_id, folder_id, name, method, url, data)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(id, collectionId, folderId, node.name, node.method, node.url, node.data)
        requests++
      }
    }
    return requests
  }

  function freeEnvironmentName(workspaceId: string, wanted: string): string {
    const taken = db.prepare('SELECT 1 FROM environments WHERE workspace_id = ? AND name = ?')
    let name = wanted
    for (let n = 2; taken.get(workspaceId, name); n++) name = `${wanted} (${n})`
    return name
  }

  async function tree(collectionId: string): Promise<TransferNode[]> {
    const folders = db
      .prepare(
        `SELECT id, parent_id AS parentId, name FROM folders WHERE collection_id = ?
         ORDER BY name COLLATE NOCASE`
      )
      .all(collectionId) as unknown as { id: string; parentId: string | null; name: string }[]
    const requests = db
      .prepare(
        `SELECT folder_id AS folderId, name, data FROM requests WHERE collection_id = ?
         ORDER BY name COLLATE NOCASE`
      )
      .all(collectionId) as unknown as { folderId: string | null; name: string; data: string }[]

    const level = (parent: string | null): Promise<TransferNode[]> =>
      Promise.all([
        ...folders
          .filter((f) => f.parentId === parent)
          .map(async (f): Promise<TransferNode> => ({
            kind: 'folder',
            name: f.name,
            items: await level(f.id)
          })),
        ...requests
          .filter((r) => r.folderId === parent)
          .map(async (r): Promise<TransferNode> => ({
            kind: 'request',
            name: r.name,
            draft: await drafts.deserialize(r.data)
          }))
      ])
    return level(null)
  }

  return {
    async importCollection(
      workspaceId: string,
      json: string,
      includeScripts = false
    ): Promise<ImportSummary> {
      let parsed
      try {
        parsed = fromPostman(JSON.parse(json.replace(/^\uFEFF/, '')), includeScripts)
      } catch (error) {
        throw new UserError(
          error instanceof SyntaxError ? 'That file is not valid JSON.' : (error as Error).message
        )
      }
      const prepared = await prepare(parsed.items)

      const requests = transaction(db, () => {
        const collectionId = crypto.randomUUID()
        db.prepare('INSERT INTO collections (id, workspace_id, name) VALUES (?, ?, ?)').run(
          collectionId,
          workspaceId,
          parsed.name
        )
        return insert(prepared, collectionId, null)
      })

      let environment: string | undefined
      if (parsed.variables.length) {
        environment = freeEnvironmentName(workspaceId, parsed.name)
        const environmentId = crypto.randomUUID()
        db.prepare('INSERT INTO environments (id, workspace_id, name) VALUES (?, ?, ?)').run(
          environmentId,
          workspaceId,
          environment
        )
        await environments.save(
          environmentId,
          parsed.variables.slice(0, 500).map((v) => ({ id: crypto.randomUUID(), ...v }))
        )
      }

      return { name: parsed.name, requests, environment, warnings: parsed.warnings }
    },

    async exportCollection(collectionId: string, includeSecrets: boolean) {
      const found = db.prepare('SELECT name FROM collections WHERE id = ?').get(collectionId) as
        | { name: string }
        | undefined
      if (!found) throw new UserError('That collection no longer exists.')
      const document = toPostman(found.name, await tree(collectionId), includeSecrets)
      return { name: found.name, json: JSON.stringify(document, null, 2) }
    }
  }
}

export type TransferService = ReturnType<typeof createTransferService>
