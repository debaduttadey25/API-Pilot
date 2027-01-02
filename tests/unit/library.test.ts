import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrate, openDatabase } from '../../src/main/database/connection'
import { MIGRATIONS } from '../../src/main/database/migrations'
import { createLibraryService, type LibraryService } from '../../src/main/services/library.service'
import { createRequestSchema, createNodeSchema } from '../../src/shared/library'
import { draft } from './helpers'

const codec = {
  encrypt: async (v: string) => `enc:v1:${Buffer.from(v).toString('base64')}`,
  decrypt: async (v: string) => Buffer.from(v.slice(7), 'base64').toString()
}
let issued = 0
const paths = new Map([['token-1', 'C:/uploads/report.pdf']])
const files = {
  pathFor: (token: string) => paths.get(token),
  register: (path: string) => {
    const token = `again-${++issued}`
    paths.set(token, path)
    return token
  }
}

let dir: string
let db: DatabaseSync
let library: LibraryService
const open = (): void => {
  db = openDatabase(join(dir, 'test.db'))
  library = createLibraryService(db, codec, files)
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-db-'))
  open()
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

function seed() {
  const { workspaceId } = library.load()
  const collectionId = library.createNode({ kind: 'collection', workspaceId, name: 'Users API' })
  const outer = library.createNode({ kind: 'folder', collectionId, parentId: null, name: 'admin' })
  const inner = library.createNode({ kind: 'folder', collectionId, parentId: outer, name: 'roles' })
  return { workspaceId, collectionId, outer, inner }
}

const count = (table: string): number =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n

describe('migrations', () => {
  it('creates the schema once and survives reopening', () => {
    seed()
    db.close()
    open()
    expect(library.load().collections).toHaveLength(1)
    expect(library.load().workspaces).toHaveLength(1)
  })

  it('refuses a database from a newer version', () => {
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`)
    expect(() => migrate(db)).toThrow(/newer version/)
  })

  it('rolls back a migration that fails half way', () => {
    const broken = [...MIGRATIONS, 'CREATE TABLE half (x); NOT SQL']
    expect(() => migrate(db, broken)).toThrow()
    expect(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'half'").get()).toBeUndefined()
  })

  it('creates every table', () => {
    const names = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => (row as { name: string }).name)
    expect(names).toEqual([
      'collections', 'environment_variables', 'environments', 'folders',
      'open_tabs', 'request_history', 'requests', 'workspaces'
    ])
  })
})

describe('library', () => {
  it('saves a request and returns it unchanged, with credentials encrypted on disk', async () => {
    const { collectionId, inner } = seed()
    const original = draft({
      method: 'POST',
      url: 'http://h/users',
      headers: [
        { id: '1', key: 'Authorization', value: 'Bearer header-secret', enabled: true },
        { id: '2', key: 'Accept', value: 'application/json', enabled: true }
      ],
      auth: { ...draft().auth, type: 'basic', username: 'me', password: 'pw-secret', bearerToken: 'tk-secret' }
    })
    const id = await library.createRequest({ collectionId, folderId: inner, name: 'Create', draft: original })

    expect((await library.getRequest(id)).draft).toEqual(original)
    const { data } = db.prepare('SELECT data FROM requests').get() as { data: string }
    expect(data).not.toMatch(/header-secret|pw-secret|tk-secret/)
    expect(data).toContain('application/json')
  })

  it('stores upload paths but hands out new tokens instead of paths', async () => {
    const { collectionId } = seed()
    const multipart = [
      { id: '1', key: 'doc', value: '', enabled: true, kind: 'file' as const, fileToken: 'token-1', fileName: 'report.pdf' }
    ]
    const id = await library.createRequest({
      collectionId,
      folderId: null,
      name: 'Upload',
      draft: draft({ body: { ...draft().body, type: 'multipart', multipart } })
    })
    const loaded = await library.getRequest(id)
    expect(JSON.stringify(loaded)).not.toContain('C:/uploads')
    expect(loaded.draft.body.multipart[0]!.fileToken).toMatch(/^again-/)
  })

  it('cascades deletes through folders and collections', async () => {
    const { collectionId, outer, inner } = seed()
    await library.createRequest({ collectionId, folderId: inner, name: 'a', draft: draft() })
    library.remove('folder', outer)
    expect([count('folders'), count('requests')]).toEqual([0, 0])

    await library.createRequest({ collectionId, folderId: null, name: 'b', draft: draft() })
    library.remove('collection', collectionId)
    expect(count('requests')).toBe(0)
  })

  it('keeps one workspace and separates their contents', () => {
    const { workspaceId } = seed()
    expect(() => library.remove('workspace', workspaceId)).toThrow(/at least one/)
    const other = library.createNode({ kind: 'workspace', name: 'Other' })
    expect(library.load(other).collections).toEqual([])
    library.remove('workspace', workspaceId)
    expect(library.load(workspaceId).workspaceId).toBe(other)
    expect(count('folders')).toBe(0)
  })

  it('refuses locations that do not match', async () => {
    const { workspaceId, inner } = seed()
    const other = library.createNode({ kind: 'collection', workspaceId, name: 'Other' })
    await expect(
      library.createRequest({ collectionId: other, folderId: inner, name: 'x', draft: draft() })
    ).rejects.toThrow(/folder no longer exists/)
    expect(() =>
      library.createNode({ kind: 'folder', collectionId: other, parentId: inner, name: 'x' })
    ).toThrow()
    expect(() => library.rename('request', 'nope', 'x')).toThrow(/no longer exists/)
  })

  it('renames and moves', async () => {
    const { collectionId, inner } = seed()
    const id = await library.createRequest({ collectionId, folderId: null, name: 'a', draft: draft() })
    library.rename('request', id, 'renamed')
    library.moveRequest(id, collectionId, inner)
    expect(library.load().requests).toMatchObject([{ name: 'renamed', folderId: inner }])
  })

  it('validates names and never accepts a file path from outside', () => {
    expect(createNodeSchema.safeParse({ kind: 'workspace', name: '   ' }).success).toBe(false)
    const hostile = draft({
      body: {
        ...draft().body,
        multipart: [{ id: '1', key: 'k', value: '', enabled: true, kind: 'file', filePath: 'C:/secret' } as never]
      }
    })
    const parsed = createRequestSchema.parse({ collectionId: 'c', folderId: null, name: 'n', draft: hostile })
    expect(JSON.stringify(parsed)).not.toContain('C:/secret')
  })
})
