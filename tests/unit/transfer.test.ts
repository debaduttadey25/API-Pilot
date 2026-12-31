import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/database/connection'
import { createDraftStorage } from '../../src/main/services/drafts'
import { createEnvironmentService } from '../../src/main/services/environment.service'
import { createLibraryService } from '../../src/main/services/library.service'
import { createTransferService } from '../../src/main/services/transfer.service'

const codec = {
  encrypt: async (v: string) => `enc:v1:${Buffer.from(v).toString('base64')}`,
  decrypt: async (v: string) => Buffer.from(v.slice(7), 'base64').toString()
}
const files = { pathFor: () => undefined, register: () => undefined }
const FIXTURE = readFileSync('tests/fixtures.postman.json', 'utf8')

let dir: string
let db: DatabaseSync
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-transfer-'))
  db = openDatabase(join(dir, 'test.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

function setup() {
  const library = createLibraryService(db, codec, files)
  const environments = createEnvironmentService(db, codec)
  const transfer = createTransferService(db, createDraftStorage(codec, files), environments)
  const { workspaceId } = library.load()
  const request = async (name: string) =>
    (await library.getRequest(library.load().requests.find((r) => r.name === name)!.id)).draft
  return { library, environments, transfer, workspaceId, request }
}

describe('Postman collections', () => {
  it('imports folders, requests, inherited auth and variables', async () => {
    const { library, environments, transfer, workspaceId, request } = setup()
    const summary = await transfer.importCollection(workspaceId, FIXTURE, true)
    expect(summary).toMatchObject({ name: 'Shop API', requests: 3, environment: 'Shop API' })
    expect(summary.warnings.join(' ')).toMatch(/HEAD is not supported.*|chosen again/)
    expect(library.load().folders.map((f) => f.name)).toEqual(['Users'])

    const user = await request('Get user')
    expect(user.url).toBe('{{BASE}}/users/42?full=1')
    expect(user.params.map((p) => [p.key, p.enabled])).toEqual([['full', true], ['debug', false]])
    expect(user.headers.map((h) => h.enabled)).toEqual([true, false])
    expect(user.auth).toMatchObject({ type: 'bearer', bearerToken: '{{TOKEN}}' })
    expect(user.testScript).toContain('pm.test')

    const login = await request('Login')
    expect(login.auth).toMatchObject({ type: 'basic', username: 'ada', password: 'lovelace' })
    expect(login.body).toMatchObject({ type: 'json', json: '{"a":1}' })

    // A path named by the file is never attached.
    const upload = await request('Upload')
    expect(upload.body.multipart[0]).toMatchObject({ kind: 'file', value: '' })
    expect(JSON.stringify(upload)).not.toContain('private')

    const stored = JSON.stringify([
      db.prepare('SELECT data FROM requests').all(),
      db.prepare('SELECT value FROM environment_variables').all()
    ])
    expect(stored).not.toMatch(/lovelace|imported-secret/)
    const loaded = await environments.load(workspaceId)
    expect(loaded.environments[0]!.variables.map((v) => v.name)).toEqual(['BASE', 'TOKEN'])

    expect((await transfer.importCollection(workspaceId, FIXTURE)).environment).toBe('Shop API (2)')
  })

  it('round-trips through export, without credentials unless asked', async () => {
    const { library, transfer, workspaceId, request } = setup()
    await transfer.importCollection(workspaceId, FIXTURE, true)
    const original = await request('Get user')
    const id = library.load().collections[0]!.id

    const safe = await transfer.exportCollection(id, false)
    expect(safe.json).not.toContain('lovelace')
    expect(safe.json).toContain('{{TOKEN}}')
    const full = await transfer.exportCollection(id, true)
    expect(full.json).toContain('lovelace')

    library.remove('collection', id)
    expect((await transfer.importCollection(workspaceId, full.json, true)).requests).toBe(3)
    const again = await request('Get user')
    const plain = (d: typeof original) => ({
      ...d,
      params: d.params.map(({ key, value, enabled }) => [key, value, enabled]),
      headers: d.headers.map(({ key, value, enabled }) => [key, value, enabled])
    })
    expect(plain(again)).toEqual(plain(original))
  })

  it('rejects anything else and leaves nothing behind', async () => {
    const { library, transfer, workspaceId } = setup()
    await expect(transfer.importCollection(workspaceId, '{')).rejects.toThrow('not valid JSON')
    await expect(transfer.importCollection(workspaceId, '{"a":1}')).rejects.toThrow('not a Postman')
    expect(library.load().collections).toEqual([])
  })
})
