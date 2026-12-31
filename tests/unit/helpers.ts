import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { RequestDraft } from '../../src/shared/request'
import { newDraft } from '../../src/renderer/src/lib/request'

export const draft = (patch: Partial<RequestDraft> = {}): RequestDraft => ({ ...newDraft(), ...patch })

export const SCRIPT_WORKER = resolve('test-results/worker/script-worker.mjs')

/** A 1x1 transparent PNG. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

export interface TestServer {
  url: string
  /** Paths requested so far. */
  hits: string[]
  close: () => Promise<void>
}

/** A small local API, so tests exercise real sockets without the internet. */
export async function startServer(): Promise<TestServer> {
  const hits: string[] = []
  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const { pathname, searchParams } = new URL(req.url!, 'http://x')
    hits.push(pathname)
    const json = (status: number, data: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(data))
    }

    if (pathname === '/slow') return void setTimeout(() => json(200, {}), 10_000).unref()
    if (pathname === '/redirect') {
      res.writeHead(Number(searchParams.get('status') ?? 302), {
        location: searchParams.get('to') ?? '/echo'
      })
      return void res.end()
    }
    if (pathname === '/gzip') {
      res.writeHead(200, { 'content-type': 'text/plain', 'content-encoding': 'gzip' })
      return void res.end(gzipSync('compressed hello'))
    }
    if (pathname === '/big') return void res.end(Buffer.alloc(11 * 1024 * 1024, 'a'))
    if (pathname === '/png') {
      res.writeHead(200, { 'content-type': 'image/png' })
      return void res.end(PNG)
    }
    if (pathname === '/bigid') {
      res.writeHead(200, {
        'content-type': 'application/json',
        'x-trace': 'abc123',
        'set-cookie': ['session=s3cr3t; Path=/; HttpOnly; SameSite=Lax', 'theme=dark; Max-Age=60']
      })
      return void res.end('{"id":9007199254740993,"tags":["needle","other"],"empty":{}}')
    }
    if (pathname === '/bigjson') {
      res.writeHead(200, { 'content-type': 'application/json' })
      const rows = Array.from({ length: 90_000 }, (_, i) => ({ i, name: 'item-' + i, pad: 'x'.repeat(60) }))
      return void res.end(JSON.stringify(rows))
    }
    if (pathname === '/hostile') {
      const origin = `http://${req.headers.host}`
      res.writeHead(200, { 'content-type': 'text/html' })
      return void res.end(`<!doctype html>
        <meta http-equiv="refresh" content="0;url=${origin}/canary-refresh">
        <link rel="stylesheet" href="${origin}/canary-style">
        <h1 style="color: green">Preview heading</h1>
        <img src="${origin}/canary-image">
        <script>new Image().src = '${origin}/canary-script'; parent.document.title = 'owned'</script>`)
    }
    if (pathname === '/binary') return void res.end(Buffer.from([1, 0, 2]))
    if (pathname === '/drop') {
      res.writeHead(200, { 'content-length': '100' })
      res.write('partial')
      return void setTimeout(() => res.destroy(), 20)
    }
    json(pathname === '/missing' ? 404 : 200, {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: Buffer.concat(chunks).toString()
    })
  }

  const server = createServer((req, res) => void handler(req, res))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    hits,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections()
        server.close(() => done())
      })
  }
}
