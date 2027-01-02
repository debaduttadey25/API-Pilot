import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/database/connection'
import { createDraftStorage } from '../../src/main/services/drafts'
import { createEnvironmentService } from '../../src/main/services/environment.service'
import { createHistoryService, HISTORY_LIMIT } from '../../src/main/services/history.service'
import { createLibraryService } from '../../src/main/services/library.service'
import { createRequestService } from '../../src/main/services/request.service'
import { dayLabel, filterHistory } from '../../src/renderer/src/lib/history'
import { draft, SCRIPT_WORKER, startServer, type TestServer } from './helpers'

const codec = {
  encrypt: async (v: string) => `enc:v1:${Buffer.from(v).toString('base64')}`,
  decrypt: async (v: string) => Buffer.from(v.slice(7), 'base64').toString()
}
const files = { pathFor: () => undefined, register: () => undefined }

let server: TestServer
let dir: string
let db: DatabaseSync
beforeAll(async () => {
  server = await startServer()
})
afterAll(() => server.close())
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-history-'))
  db = openDatabase(join(dir, 'test.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

async function setup() {
  const library = createLibraryService(db, codec, files)
  const environments = createEnvironmentService(db, codec)
  const history = createHistoryService(db, createDraftStorage(codec, files))
  const { workspaceId } = library.load()
  const environmentId = library.createNode({ kind: 'environment', workspaceId, name: 'Dev' })
  await environments.save(environmentId, [
    { id: '1', name: 'BASE', value: server.url, secret: false, enabled: true },
    { id: '2', name: 'KEY', value: 'var-secret', secret: true, enabled: true }
  ])
  const service = createRequestService({
    readFile: () => ({ name: '', data: Buffer.alloc(0) }),
    userAgent: 't',
    scriptWorker: SCRIPT_WORKER,
    environments,
    history
  })
  const send = (patch: Parameters<typeof draft>[0], savedId?: string) =>
    service.send({
      requestId: crypto.randomUUID(),
      draft: draft(patch),
      context: { workspaceId, environmentId, savedId }
    })
  return { library, history, workspaceId, send }
}

const stored = (): string => JSON.stringify(db.prepare('SELECT * FROM request_history').all())

describe('request history', () => {
  it('records what was sent, without secrets on disk', async () => {
    const { send, history, workspaceId } = await setup()
    await send({
      url: '{{BASE}}/echo?k={{KEY}}',
      auth: { ...draft().auth, type: 'bearer', bearerToken: 'auth-secret' }
    })
    const [entry] = history.list(workspaceId)
    expect(entry).toMatchObject({ method: 'GET', status: 200, error: null })
    expect(entry!.url).toBe(`${server.url}/echo?k=••••••`)
    expect(stored()).not.toMatch(/var-secret|auth-secret/)

    // Reopening gives the request as written, ready to run against any environment.
    const detail = await history.get(entry!.id)
    expect(detail.draft.url).toBe('{{BASE}}/echo?k={{KEY}}')
    expect(detail.draft.auth.bearerToken).toBe('auth-secret')
  })

  it('masks passwords written into the URL', async () => {
    const { send, history, workspaceId } = await setup()
    await send({ url: `${server.url.replace('//', '//me:url-secret@')}/echo` })
    expect(history.list(workspaceId)[0]!.url).toContain('me:••••••@')
    expect(history.list(workspaceId)[0]!.url).not.toContain('url-secret')
  })

  it('records network failures once, but not requests that never left', async () => {
    const { send, history, workspaceId } = await setup()
    await send({ url: '{{NOPE}}' })
    await send({ url: '{{BASE}}', body: { ...draft().body, type: 'json', json: '{' } })
    await send({ url: '{{BASE}}', preRequestScript: 'throw 1' })
    expect(history.list(workspaceId)).toEqual([])

    await send({ url: 'http://127.0.0.1:1' })
    await send({ url: '{{BASE}}/echo', testScript: 'throw new Error("x")' })
    expect(history.list(workspaceId).map((e) => [e.status, e.error])).toEqual([
      [200, null],
      [null, 'CONNECTION_REFUSED']
    ])
  })

  it('links to the saved request only while it exists', async () => {
    const { send, library, workspaceId } = await setup()
    const collectionId = library.createNode({ kind: 'collection', workspaceId, name: 'C' })
    const id = await library.createRequest({ collectionId, folderId: null, name: 'r', draft: draft() })
    await send({ url: '{{BASE}}/echo' }, id)
    await send({ url: '{{BASE}}/echo?other' }, 'deleted-meanwhile')
    library.remove('request', id)
    const links = db.prepare('SELECT request_id FROM request_history').all()
    expect(links.map((r) => (r as { request_id: unknown }).request_id)).toEqual([null, null])
  })

  it('keeps a bounded number of entries and can be cleared', async () => {
    const { history, workspaceId } = await setup()
    const run = { workspaceId, savedId: null, method: 'GET', status: 200, durationMs: 1, error: null, draft: draft() }
    for (let i = 0; i <= HISTORY_LIMIT; i++) await history.record({ ...run, url: `u${i}` })
    const list = history.list(workspaceId)
    expect(list).toHaveLength(HISTORY_LIMIT)
    expect(list[0]!.url).toBe(`u${HISTORY_LIMIT}`)
    history.remove(list[0]!.id)
    expect(history.list(workspaceId)).toHaveLength(HISTORY_LIMIT - 1)
    history.clear(workspaceId)
    expect(history.list(workspaceId)).toEqual([])
    // Over 500 real writes, which can be slow on a busy disk.
  }, 30_000)

  it('filters by method and text, and labels days', () => {
    const entry = { id: '1', durationMs: 1, error: null, executedAt: new Date().toISOString() }
    const entries = [
      { ...entry, method: 'GET' as const, url: 'http://a/users', status: 200 },
      { ...entry, method: 'POST' as const, url: 'http://a/orders', status: 404 }
    ]
    expect(filterHistory(entries, 'USERS', 'all')).toHaveLength(1)
    expect(filterHistory(entries, '404', 'all')[0]!.method).toBe('POST')
    expect(filterHistory(entries, '', 'POST')).toHaveLength(1)
    const now = new Date(2026, 0, 1, 0, 30)
    expect(dayLabel(new Date(2026, 0, 1, 0, 1).toISOString(), now)).toBe('Today')
    expect(dayLabel(new Date(2025, 11, 31, 23, 59).toISOString(), now)).toBe('Yesterday')
  })
})

describe('repeated requests', () => {
  it('keeps one entry per method and URL, moved to the top', async () => {
    const { send, history, workspaceId } = await setup()
    await send({ url: '{{BASE}}/echo?a' })
    const { id } = history.list(workspaceId)[0]!
    await send({ url: '{{BASE}}/echo?b' })
    await send({ url: '{{BASE}}/echo?a', testScript: '// changed' })
    await send({ url: '{{BASE}}/echo?a', method: 'POST' })

    const list = history.list(workspaceId)
    expect(list.map((e) => `${e.method} ${e.url.slice(-1)}`)).toEqual(['POST a', 'GET a', 'GET b'])
    expect(list[1]!.id).toBe(id)
    expect((await history.get(id)).draft.testScript).toBe('// changed')
  })

  it('hides and removes repeats left by earlier versions', async () => {
    const { history, workspaceId } = await setup()
    const insert = db.prepare(
      `INSERT INTO request_history (id, workspace_id, method, url, data) VALUES (?, ?, 'GET', 'u', '{}')`
    )
    insert.run('old', workspaceId)
    insert.run('new', workspaceId)
    expect(history.list(workspaceId).map((e) => e.id)).toEqual(['new'])
    history.remove('new')
    expect(history.list(workspaceId)).toEqual([])
  })
})
