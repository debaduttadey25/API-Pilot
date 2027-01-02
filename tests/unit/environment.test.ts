import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { migrate, openDatabase } from '../../src/main/database/connection'
import { MIGRATIONS } from '../../src/main/database/migrations'
import { substitute } from '../../src/main/http/substitute'
import { createEnvironmentService } from '../../src/main/services/environment.service'
import { createLibraryService } from '../../src/main/services/library.service'
import { createRequestService } from '../../src/main/services/request.service'
import { effectiveVariables, interpolate, type Variable } from '../../src/shared/variables'
import { draft, SCRIPT_WORKER, startServer, type TestServer } from './helpers'

const codec = {
  encrypt: async (v: string) => `enc:v1:${Buffer.from(v).toString('base64')}`,
  decrypt: async (v: string) => Buffer.from(v.slice(7), 'base64').toString()
}
const files = { pathFor: () => undefined, register: () => undefined }
const variable = (name: string, value: string, patch: Partial<Variable> = {}): Variable => ({
  id: crypto.randomUUID(),
  name,
  value,
  secret: false,
  enabled: true,
  ...patch
})

let server: TestServer
let dir: string
let db: DatabaseSync
beforeAll(async () => {
  server = await startServer()
})
afterAll(() => server.close())
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-env-'))
  db = openDatabase(join(dir, 'test.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

async function setup() {
  const library = createLibraryService(db, codec, files)
  const environments = createEnvironmentService(db, codec)
  const { workspaceId } = library.load()
  const dev = library.createNode({ kind: 'environment', workspaceId, name: 'Development' })
  const { globals } = await environments.load(workspaceId)
  await environments.save(globals.id, [variable('BASE', server.url), variable('WHO', 'global')])
  await environments.save(dev, [
    variable('WHO', 'dev'),
    variable('API_TOKEN', 'sekrit', { secret: true }),
    variable('OFF', 'x', { enabled: false })
  ])
  const service = createRequestService({
    readFile: () => ({ name: '', data: Buffer.alloc(0) }),
    userAgent: 't',
    scriptWorker: SCRIPT_WORKER,
    environments
  })
  const context = { workspaceId, environmentId: dev }
  const send = (patch: Parameters<typeof draft>[0]) =>
    service.send({ requestId: crypto.randomUUID(), draft: draft(patch), context })
  return { library, environments, workspaceId, dev, send }
}

describe('interpolation', () => {
  const lookup = (values: Record<string, string>) => (name: string) => values[name]

  it('fills nested references, keeps unknown ones and survives cycles', () => {
    expect(interpolate('{{ A }}/{{B}}', lookup({ A: '{{B}}x' }))).toBe('{{B}}x/{{B}}')
    expect(interpolate('{{A}}', lookup({ A: '{{A}}' }))).toBe('{{A}}')
  })

  it('layers the environment over globals and skips disabled values', () => {
    const map = effectiveVariables(
      {
        globals: { id: 'g', name: '', variables: [variable('A', '1'), variable('B', '1')] },
        environments: [
          { id: 'e', name: 'E', variables: [variable('A', '2'), variable('B', '2', { enabled: false })] }
        ]
      },
      'e'
    )
    expect([map.get('A')?.value, map.get('B')?.value]).toEqual(['2', '1'])
  })

  it('marks headers that received a secret, however indirectly', () => {
    const map = new Map([
      ['T', { value: 's', secret: true, source: 'global' as const }],
      ['H', { value: 'v {{T}}', secret: false, source: 'global' as const }]
    ])
    const headers = [
      { id: '1', key: 'X-One', value: '{{H}}', enabled: true },
      { id: '2', key: 'X-Two', value: 'plain', enabled: true }
    ]
    expect(substitute(draft({ url: 'http://h', headers }), map).secretHeaders).toEqual(['X-One'])
  })
})

describe('environments', () => {
  it('upgrades a version 1 database without losing anything', () => {
    const old = new DatabaseSync(join(dir, 'old.db'))
    migrate(old, MIGRATIONS.slice(0, 1))
    old.exec("INSERT INTO workspaces (id, name) VALUES ('w', 'Kept')")
    old.exec("INSERT INTO environments (id, workspace_id, name) VALUES ('e', 'w', 'Prod')")
    old.close()
    const upgraded = openDatabase(join(dir, 'old.db'))
    expect(upgraded.prepare('SELECT name, is_global FROM environments').get()).toEqual(
      Object.assign(Object.create(null), { name: 'Prod', is_global: 0 })
    )
    upgraded.close()
  })

  it('encrypts secrets on disk and returns them on load', async () => {
    const { environments, workspaceId } = await setup()
    const stored = JSON.stringify(db.prepare('SELECT value FROM environment_variables').all())
    expect(stored).not.toContain('sekrit')
    const { environments: list } = await environments.load(workspaceId)
    expect(list[0]!.variables[1]).toMatchObject({ value: 'sekrit', secret: true })
  })

  it('refuses duplicate names with a readable message', async () => {
    const { library, workspaceId } = await setup()
    expect(() =>
      library.createNode({ kind: 'environment', workspaceId, name: 'Development' })
    ).toThrow('An environment with that name already exists.')
  })

  it('substitutes into URL, headers, auth and body when sending', async () => {
    const { send } = await setup()
    const result = await send({
      method: 'POST',
      url: '{{BASE}}/echo?who={{WHO}}',
      headers: [{ id: '1', key: 'X-{{WHO}}', value: '{{OFF}}', enabled: true }],
      auth: { ...draft().auth, type: 'bearer', bearerToken: '{{API_TOKEN}}' },
      body: { ...draft().body, type: 'json', json: '{"by":"{{WHO}}"}' }
    })
    if (!result.ok) throw new Error(result.error.message)
    const seen = JSON.parse(result.response.body)
    expect(seen.url).toBe('/echo?who=dev')
    expect(seen.headers).toMatchObject({ authorization: 'Bearer sekrit', 'x-dev': '{{OFF}}' })
    expect(seen.body).toBe('{"by":"dev"}')
    expect(result.unresolved).toEqual(['OFF'])
  })

  it('names undefined variables in the URL', async () => {
    const { send } = await setup()
    const result = await send({ url: '{{NOPE}}/x' })
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_URL' } })
    expect(!result.ok && result.error.message).toContain('NOPE')
  })

  it('lets scripts read variables and save new ones', async () => {
    const { send, environments, workspaceId } = await setup()
    const first = await send({
      url: '{{BASE}}/echo?v={{TEMP}}',
      preRequestScript: "pm.variables.set('TEMP', 'one-off'); console.log(pm.environment.get('WHO'))",
      testScript: "pm.environment.set('session_token', 'fresh'); pm.environment.set('WHO', 'changed')"
    })
    expect(first).toMatchObject({ ok: true, variablesChanged: true, logs: ['dev'] })

    const saved = (await environments.load(workspaceId)).environments[0]!.variables
    expect(saved.find((v) => v.name === 'session_token')).toMatchObject({ value: 'fresh', secret: true })
    expect(saved.find((v) => v.name === 'WHO')).toMatchObject({ value: 'changed', secret: false })
    expect(saved.find((v) => v.name === 'TEMP')).toBeUndefined()

    const second = await send({ url: '{{BASE}}/echo?t={{session_token}}' })
    expect(second.ok && JSON.parse(second.response.body).url).toBe('/echo?t=fresh')

    await send({ url: '{{BASE}}/echo', testScript: "pm.environment.unset('session_token')" })
    const after = (await environments.load(workspaceId)).environments[0]!.variables
    expect(after.map((v) => v.name)).not.toContain('session_token')
  })
})
