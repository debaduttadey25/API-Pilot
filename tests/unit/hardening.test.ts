import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { openDatabase } from '../../src/main/database/connection'
import { createDraftStorage } from '../../src/main/services/drafts'
import { createEnvironmentService } from '../../src/main/services/environment.service'
import { createHistoryService } from '../../src/main/services/history.service'
import { createLibraryService } from '../../src/main/services/library.service'
import { createRequestService } from '../../src/main/services/request.service'
import { fromPostman } from '../../src/shared/postman'
import { interpolate, type Variable } from '../../src/shared/variables'
import { prettyJson } from '../../src/renderer/src/lib/prettyJson'
import { draft, SCRIPT_WORKER } from './helpers'

const codec = {
  encrypt: async (v: string) => `enc:v1:${Buffer.from(v).toString('base64')}`,
  decrypt: async (v: string) => Buffer.from(v.slice(7), 'base64').toString()
}
const variable = (name: string, value: string, secret = false): Variable => ({
  id: crypto.randomUUID(),
  name,
  value,
  secret,
  enabled: true
})

/** Echoes headers and URL, so tests can see exactly what arrived. */
const echo: http.RequestListener = (req, res) =>
  res.end(JSON.stringify({ url: req.url, headers: req.headers }))

let other: http.Server
let server: http.Server
let dir: string
let db: DatabaseSync
let base: string
let otherBase: string

const listen = (s: http.Server): Promise<string> =>
  new Promise((done) =>
    s.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${(s.address() as AddressInfo).port}`))
  )

beforeAll(async () => {
  other = http.createServer(echo)
  otherBase = await listen(other)
  server = http.createServer((req, res) => {
    if (req.url === '/away') res.writeHead(302, { location: `${otherBase}/landed` }).end()
    else if (req.url === '/reference') res.end(JSON.stringify({ next: '{{password}}' }))
    else if (req.url === '/no-content') res.writeHead(204, { 'content-encoding': 'gzip' }).end()
    else if (req.url === '/empty') res.writeHead(200, { 'content-encoding': 'gzip' }).end()
    else if (req.url === '/gz') res.writeHead(200, { 'content-encoding': 'gzip' }).end(gzipSync('ok'))
    else if (req.url === '/401') res.writeHead(401).end('no')
    else if (req.url === '/500') res.writeHead(500).end('boom')
    else echo(req, res)
  })
  base = await listen(server)
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-hard-'))
  db = openDatabase(join(dir, 'test.db'))
})
afterAll(() => {
  server.close()
  other.close()
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

async function setup() {
  const library = createLibraryService(db, codec, { pathFor: () => '', register: () => '' })
  const environments = createEnvironmentService(db, codec)
  const history = createHistoryService(
    db,
    createDraftStorage(codec, { pathFor: () => undefined, register: () => undefined })
  )
  const { workspaceId } = library.load()
  const environmentId = library.createNode({
    kind: 'environment',
    workspaceId,
    name: crypto.randomUUID()
  })
  await environments.save(environmentId, [
    variable('password', 'hunter2 &/x', true),
    variable('plain', 'visible')
  ])
  const service = createRequestService({
    readFile: () => ({ name: '', data: Buffer.alloc(0) }),
    userAgent: 't',
    scriptWorker: SCRIPT_WORKER,
    environments,
    history
  })
  const send = async (patch: Parameters<typeof draft>[0]) => {
    const result = await service.send({
      requestId: crypto.randomUUID(),
      draft: draft(patch),
      context: { workspaceId, environmentId }
    })
    if (!result.ok) throw new Error(result.error.message)
    return result
  }
  const saved = async () =>
    (await environments.load(workspaceId)).environments.find((e) => e.id === environmentId)!
      .variables
  return { send, saved, history, workspaceId, environments, environmentId }
}

describe('hardening', () => {
  it('drops credential headers on a redirect to another origin, however they were set', async () => {
    const { send } = await setup()
    const headers = ['X-API-Key', 'X-Auth-Token', 'Api-Key', 'X-Keep'].map((key, i) => ({
      id: String(i),
      key,
      value: 'literal',
      enabled: true
    }))
    const result = await send({
      url: `${base}/away`,
      headers,
      preRequestScript: "pm.request.headers.set('X-Sig', pm.variables.get('password'))"
    })
    const seen = JSON.parse(result.response.body).headers
    expect(seen['x-keep']).toBe('literal')
    for (const name of ['x-api-key', 'x-auth-token', 'api-key', 'x-sig']) {
      expect(seen[name]).toBeUndefined()
    }
  })

  it('does not expand references that a server put into a variable', async () => {
    const { send, saved } = await setup()
    await send({
      url: `${base}/reference`,
      testScript: "pm.environment.set('next', pm.response.json().next)"
    })
    expect((await saved()).find((v) => v.name === 'next')).toMatchObject({ literal: true })
    const result = await send({ url: `${base}/echo?n={{next}}` })
    expect(result.response.body).toContain('n={{password}}')
    expect(result.response.body).not.toContain('hunter2')
  })

  it('keeps a secret a script pasted into the URL out of history', async () => {
    const { send, history, workspaceId } = await setup()
    await send({
      url: `${base}/echo`,
      preRequestScript:
        "pm.request.url = pm.request.url + '?t=' + encodeURIComponent(pm.environment.get('password'))"
    })
    const { url } = history.list(workspaceId)[0]!
    expect(url).toContain('t=••••••')
    expect(url).not.toContain('hunter2')
  })

  it('refuses unacceptable variables from scripts', async () => {
    const { send, saved, environments, environmentId } = await setup()
    const result = await send({
      url: `${base}/echo`,
      testScript:
        "for (let i = 0; i < 2000; i++) pm.environment.set('v' + i, 'x'); pm.environment.set('a{b}', 'x')"
    })
    expect(await saved()).toHaveLength(500)
    expect(result.logs.join()).toContain('over the limit')
    await environments.save(environmentId, await saved())
  })

  it('bounds variables that multiply', () => {
    const values: Record<string, string> = { a: '{{b}}'.repeat(100) }
    values.b = '{{c}}'.repeat(100)
    values.c = '{{d}}'.repeat(100)
    values.d = 'x'.repeat(100)
    const started = performance.now()
    expect(interpolate('{{a}}'.repeat(100), (n) => values[n]).length).toBeLessThan(10_000_000)
    expect(performance.now() - started).toBeLessThan(3000)
  })

  it('gives up formatting JSON that would not fit in memory', () => {
    const deep = `${'['.repeat(100)}${'1,'.repeat(400_000)}1${']'.repeat(100)}`
    expect(prettyJson(deep)).toBeNull()
  })

  it('shows empty replies that claim to be compressed, and error statuses', async () => {
    const { send } = await setup()
    for (const [path, status, body] of [
      ['/no-content', 204, ''],
      ['/empty', 200, ''],
      ['/gz', 200, 'ok'],
      ['/401', 401, 'no'],
      ['/500', 500, 'boom']
    ] as const) {
      expect((await send({ url: base + path })).response).toMatchObject({ status, body })
    }
  })

  it('leaves imported scripts out unless asked, and says so', () => {
    const file = {
      info: { name: 'x' },
      item: [
        {
          name: 'a',
          request: { url: 'http://h' },
          event: [{ listen: 'prerequest', script: { exec: ['evil()'] } }]
        }
      ]
    }
    const safe = fromPostman(file)
    expect(JSON.stringify(safe.items)).not.toContain('evil')
    expect(safe.warnings.join()).toContain('left out')
    expect(JSON.stringify(fromPostman(file, true).items)).toContain('evil')
  })
})

const OPENSSL = 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe'

describe.runIf(existsSync(OPENSSL))('a self-signed certificate', () => {
  it('is reported as an SSL error until verification is turned off', async () => {
    const [key, cert] = [join(dir, 'key.pem'), join(dir, 'cert.pem')]
    execFileSync(
      OPENSSL,
      ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
        '-keyout', key, '-out', cert],
      { stdio: 'ignore' }
    )
    const secure = https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, echo)
    const url = (await listen(secure)).replace('http:', 'https:')
    const service = createRequestService({
      readFile: () => ({ name: '', data: Buffer.alloc(0) }),
      userAgent: 't',
      scriptWorker: SCRIPT_WORKER
    })
    const run = (verifyTls: boolean) =>
      service.send({
        requestId: crypto.randomUUID(),
        draft: draft({ url, options: { timeoutMs: 5000, followRedirects: true, verifyTls } })
      })
    expect(await run(true)).toMatchObject({ ok: false, error: { code: 'SSL' } })
    expect(await run(false)).toMatchObject({ ok: true })
    secure.close()
  })
})

describe('several requests at once', () => {
  it('keeps each response and every script change', async () => {
    const { send, saved, environments, environmentId } = await setup()
    await Promise.all(
      [1, 2, 3, 4].map((n) =>
        send({ url: `${base}/echo`, testScript: `pm.environment.set('parallel${n}', 'x')` })
      )
    )
    const names = (await saved()).map((v) => v.name)
    expect(names).toEqual(expect.arrayContaining(['parallel1', 'parallel2', 'parallel3', 'parallel4']))
    // A failed change must not block the ones after it.
    await expect(environments.apply('gone', [{ name: 'a', value: 'b' }])).rejects.toThrow()
    expect(await environments.apply(environmentId, [{ name: 'after', value: 'y' }])).toBe(0)
  })
})
