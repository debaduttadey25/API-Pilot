import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { toRequestError } from '../../src/main/http/errors'
import { createRequestService } from '../../src/main/services/request.service'
import type { RequestDraft } from '../../src/shared/request'
import type { SendResult } from '../../src/shared/response'
import { draft, SCRIPT_WORKER, startServer, type TestServer } from './helpers'

let server: TestServer
let other: TestServer
beforeAll(async () => {
  server = await startServer()
  other = await startServer()
})
afterAll(async () => {
  await server.close()
  await other.close()
})

const service = createRequestService({
  readFile: () => ({ name: 'a "b".txt', data: Buffer.from('file-data') }),
  userAgent: 'APIPilot/test',
  scriptWorker: SCRIPT_WORKER
})
const send = (patch: Partial<RequestDraft>): Promise<SendResult> =>
  service.send({ requestId: crypto.randomUUID(), draft: draft(patch) })

/** What the local server says it received. */
async function echo(patch: Partial<RequestDraft>) {
  const result = await send({ url: `${server.url}/echo`, ...patch })
  if (!result.ok) throw new Error(result.error.message)
  return JSON.parse(result.response.body) as {
    method: string
    url: string
    headers: Record<string, string>
    body: string
  }
}

const errorCode = async (patch: Partial<RequestDraft>): Promise<string> => {
  const result = await send(patch)
  return result.ok ? 'ok' : result.error.code
}

const row = (key: string, value: string, enabled = true) => ({ id: key, key, value, enabled })
const auth = (patch: Partial<RequestDraft['auth']>) => ({ ...draft().auth, ...patch })
const body = (patch: Partial<RequestDraft['body']>) => ({ ...draft().body, ...patch })
const options = (patch: Partial<RequestDraft['options']>) => ({ ...draft().options, ...patch })

describe('sending', () => {
  it('sends method, enabled headers and a JSON body', async () => {
    const seen = await echo({
      method: 'POST',
      headers: [row('X-On', '1'), row('X-Off', '2', false)],
      body: body({ type: 'json', json: '{"a":1}' })
    })
    expect(seen.method).toBe('POST')
    expect(seen.body).toBe('{"a":1}')
    expect(seen.headers).toMatchObject({
      'x-on': '1',
      'content-type': 'application/json',
      'user-agent': 'APIPilot/test'
    })
    expect(seen.headers['x-off']).toBeUndefined()
  })

  it('applies each authorization type', async () => {
    const bearer = await echo({ auth: auth({ type: 'bearer', bearerToken: 'tok' }) })
    expect(bearer.headers['authorization']).toBe('Bearer tok')
    const basic = await echo({ auth: auth({ type: 'basic', username: 'u', password: 'p' }) })
    expect(basic.headers['authorization']).toBe(`Basic ${Buffer.from('u:p').toString('base64')}`)
    const query = await echo({
      auth: auth({ type: 'apikey', apiKeyName: 'key', apiKeyValue: 'a b', apiKeyIn: 'query' })
    })
    expect(query.url).toBe('/echo?key=a+b')
  })

  it('encodes form and multipart bodies', async () => {
    const form = await echo({
      method: 'PUT',
      body: body({ type: 'urlencoded', urlencoded: [row('a b', '&')] })
    })
    expect(form.body).toBe('a+b=%26')

    const parts = await echo({
      method: 'PATCH',
      body: body({
        type: 'multipart',
        multipart: [{ ...row('doc', ''), kind: 'file', fileToken: 't' }]
      })
    })
    expect(parts.headers['content-type']).toMatch(/^multipart\/form-data; boundary=/)
    expect(parts.body).toContain('name="doc"; filename="a %22b%22.txt"')
    expect(parts.body).toContain('file-data')
  })

  it('decompresses, detects binary and caps large bodies', async () => {
    const gzip = await send({ url: `${server.url}/gzip` })
    expect(gzip).toMatchObject({ ok: true, response: { body: 'compressed hello' } })
    const binary = await send({ url: `${server.url}/binary` })
    expect(binary).toMatchObject({ ok: true, response: { isBinary: true, size: 3 } })
    const big = await send({ url: `${server.url}/big` })
    expect(big).toMatchObject({ ok: true, response: { truncated: true, size: 10 * 1024 * 1024 } })
  })
})

describe('redirects', () => {
  it('turns a redirected POST into a GET', async () => {
    const seen = await echo({
      method: 'POST',
      url: `${server.url}/redirect`,
      body: body({ type: 'text', text: 'x' })
    })
    expect(seen).toMatchObject({ method: 'GET', body: '' })
  })

  it('drops credentials when the redirect changes origin', async () => {
    const url = `${server.url}/redirect?status=307&to=${other.url}/echo`
    const seen = await echo({ url, auth: auth({ type: 'bearer', bearerToken: 'tok' }) })
    expect(seen.headers['authorization']).toBeUndefined()
    const key = await echo({
      url,
      auth: auth({ type: 'apikey', apiKeyName: 'X-Key', apiKeyValue: 's' })
    })
    expect(key.headers['x-key']).toBeUndefined()
  })

  it('can be switched off', async () => {
    const result = await send({
      url: `${server.url}/redirect`,
      options: options({ followRedirects: false })
    })
    expect(result).toMatchObject({ ok: true, response: { status: 302 } })
  })

  it('stops after too many', async () => {
    let target = '/echo'
    for (let i = 0; i < 11; i++) target = `/redirect?to=${encodeURIComponent(target)}`
    expect(await errorCode({ url: server.url + target })).toBe('TOO_MANY_REDIRECTS')
  })
})

describe('failures are reported, not thrown', () => {
  it('covers bad input', async () => {
    expect(await errorCode({ url: '' })).toBe('INVALID_URL')
    expect(await errorCode({ url: 'ftp://x' })).toBe('INVALID_URL')
    expect(await errorCode({ url: server.url, body: body({ type: 'json', json: '{' }) })).toBe(
      'INVALID_JSON'
    )
    expect(await errorCode({ url: server.url, headers: [row('bad name', 'x')] })).toBe(
      'INVALID_HEADER'
    )
  })

  it('covers the network', async () => {
    const closed = await startServer()
    await closed.close()
    expect(await errorCode({ url: closed.url })).toBe('CONNECTION_REFUSED')
    expect(await errorCode({ url: 'http://no-such-host.invalid' })).toBe('DNS')
    expect(await errorCode({ url: `${server.url}/drop` })).toBe('NETWORK')
  })

  it('times out and cancels', async () => {
    const url = `${server.url}/slow`
    expect(await errorCode({ url, options: options({ timeoutMs: 100 }) })).toBe('TIMEOUT')

    const pending = service.send({ requestId: 'c1', draft: draft({ url }) })
    setTimeout(() => service.cancel('c1'), 50)
    expect(await pending).toMatchObject({ ok: false, error: { code: 'CANCELLED' } })
    expect(service.cancel('c1')).toBe(false)
  })

  it('names certificate problems', () => {
    for (const code of ['DEPTH_ZERO_SELF_SIGNED_CERT', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID']) {
      expect(toRequestError(Object.assign(new Error('x'), { code })).code).toBe('SSL')
    }
  })
})

describe('scripts around a request', () => {
  it('can be cancelled while a script is running', async () => {
    const pending = service.send({
      requestId: 's1',
      draft: draft({ url: server.url, preRequestScript: 'while (true) {}' })
    })
    setTimeout(() => service.cancel('s1'), 300)
    expect(await pending).toMatchObject({ ok: false, error: { code: 'CANCELLED' } })
  })

  it('lets the pre-request script change what is sent and tests the response', async () => {
    const result = await send({
      url: `${server.url}/echo`,
      preRequestScript: "pm.request.headers.set('X-From-Script', 'yes'); console.log('pre')",
      testScript: `
        pm.test('status', () => pm.expect(pm.response.code).to.equal(200))
        pm.test('header arrived', () => pm.expect(pm.response.json().headers['x-from-script']).to.eql('yes'))
        pm.test('fails', () => pm.expect(1).to.be.above(2))
      `
    })
    expect(result.logs).toEqual(['pre'])
    expect(result.tests.map((t) => t.passed)).toEqual([true, true, false])
    expect(result.tests[2]!.error).toContain('to be above 2')
  })

  it('sends nothing when the pre-request script throws', async () => {
    expect(await errorCode({ url: server.url, preRequestScript: 'throw new Error("no")' })).toBe(
      'SCRIPT'
    )
  })
})
