import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseCurl, toCurl, type Shell } from '../../src/shared/curl'
import { newDraft, redact, row } from '../../src/shared/draft'
import type { RequestDraft } from '../../src/shared/request'
import { startServer, type TestServer } from './helpers'

const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe'

/** Quotes, shell operators, variable syntax and command substitution. */
const NASTY = `a b"c'd & echo PWNED | more > x.txt < y ^ %PATH% !PATH! $(whoami) \`id\` \\ (z) \\"`

const nasty = (): RequestDraft => ({
  ...newDraft(),
  method: 'POST',
  url: 'http://replaced/echo?q=1&r=2',
  headers: [row('X-Nasty', NASTY), row('X-Off', 'no', false), row('X-Empty', '')],
  body: { ...newDraft().body, type: 'json', json: JSON.stringify({ v: NASTY }) }
})

let server: TestServer
let dir: string
beforeAll(async () => {
  server = await startServer()
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-curl-'))
})
afterAll(async () => {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
})

function run(shell: Shell, command: string): Promise<string> {
  const child =
    shell === 'cmd'
      ? // cmd /c takes one line; the continuations only matter when pasted.
        spawn('cmd.exe', ['/d', '/s', '/c', `"${command.replace(/ \^\n\s*/g, ' ')}"`], {
          cwd: dir,
          windowsVerbatimArguments: true
        })
      : spawn(GIT_BASH, [join(dir, 'command.sh')], { cwd: dir })
  if (shell === 'bash') writeFileSync(join(dir, 'command.sh'), command)
  return new Promise((resolve, reject) => {
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err))))
  })
}

describe('generated commands, run for real', () => {
  const check = async (shell: Shell): Promise<void> => {
    const draft = { ...nasty(), url: `${server.url}/echo?q=1&r=2` }
    const seen = JSON.parse(await run(shell, toCurl(draft, shell)))
    expect(seen.method).toBe('POST')
    expect(seen.url).toBe('/echo?q=1&r=2')
    expect(seen.headers['x-nasty']).toBe(NASTY)
    expect(seen.headers['x-empty']).toBe('')
    expect(seen.headers['x-off']).toBeUndefined()
    expect(JSON.parse(seen.body)).toEqual({ v: NASTY })
    expect(existsSync(join(dir, 'x.txt'))).toBe(false)
  }

  it.runIf(process.platform === 'win32')('survives Windows cmd', () => check('cmd'))
  it.runIf(existsSync(GIT_BASH))('survives bash', () => check('bash'))
})

describe('reading commands', () => {
  it.each(['bash', 'cmd'] as const)('reads back what it writes for %s', (shell) => {
    const original = nasty()
    const { draft, warnings } = parseCurl(toCurl(original, shell))
    expect(warnings).toEqual([])
    expect(draft.method).toBe('POST')
    expect(draft.url).toBe(original.url)
    expect(draft.params.map((p) => [p.key, p.value])).toEqual([['q', '1'], ['r', '2']])
    expect(draft.headers.find((h) => h.key === 'X-Nasty')?.value).toBe(NASTY)
    expect(JSON.parse(draft.body.json)).toEqual({ v: NASTY })
  })

  it('reads a command copied from browser developer tools', () => {
    const { draft } = parseCurl(`curl 'https://api.test/users' \\
  -X 'PUT' -H 'authorization: Bearer abc.def' -H $'x-note: it\\'s\\there' \\
  --data-raw '{"a":1}' --compressed -sSL`)
    expect(draft.method).toBe('PUT')
    expect(draft.auth).toMatchObject({ type: 'bearer', bearerToken: 'abc.def' })
    expect(draft.headers.map((h) => h.value)).toEqual(["it's\there"])
    expect(draft.body).toMatchObject({ type: 'json', json: '{"a":1}' })
  })

  it('handles forms, basic auth, -G and attached short options', () => {
    const form = parseCurl('curl -XPOST -uada:p:w http://h -d a=1+2 -d "b=%26"').draft
    expect(form.auth).toMatchObject({ type: 'basic', username: 'ada', password: 'p:w' })
    expect(form.body.urlencoded.map((r) => [r.key, r.value])).toEqual([['a', '1 2'], ['b', '&']])

    const get = parseCurl('curl -G http://h/s --data-urlencode "q=a b" -k').draft
    expect([get.method, get.url, get.options.verifyTls]).toEqual(['GET', 'http://h/s?q=a%20b', false])

    const upload = parseCurl('curl http://h -F "name=x" -F "doc=@C:\\secret.txt"').draft
    expect(upload.method).toBe('POST')
    expect(upload.body.multipart[1]).toMatchObject({ kind: 'file', value: '' })
    expect(upload.body.multipart[1]!.fileToken).toBeUndefined()
  })

  it('never reads files and reports what it could not use', () => {
    const { draft, warnings } = parseCurl('curl http://h -d @secrets.env -o out.txt --http2')
    expect(draft.body.type).toBe('none')
    expect(warnings).toHaveLength(3)
  })

  it('explains what is wrong', () => {
    expect(() => parseCurl('wget http://h')).toThrow('starts with curl')
    expect(() => parseCurl("curl 'http://h")).toThrow('unclosed quote')
    expect(() => parseCurl('curl -I http://h')).toThrow('HEAD requests are not supported')
  })

  it('leaves out literal credentials but keeps references', () => {
    const draft = {
      ...newDraft(),
      auth: { ...newDraft().auth, type: 'bearer' as const, bearerToken: 'literal' },
      headers: [row('Cookie', 'sid=1'), row('Authorization', 'Bearer {{TOKEN}}')]
    }
    const safe = redact(draft, '<redacted>')
    expect(safe.auth.bearerToken).toBe('<redacted>')
    expect(safe.headers.map((h) => h.value)).toEqual(['<redacted>', 'Bearer {{TOKEN}}'])
  })
})
