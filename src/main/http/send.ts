import http from 'node:http'
import https from 'node:https'
import type { Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { SECRET_HEADER } from '../../shared/draft'
import type { HttpResponse } from '../../shared/response'
import type { PreparedRequest } from './build'
import { RequestFailure } from './errors'

export const MAX_BODY_BYTES = 10 * 1024 * 1024
const MAX_REDIRECTS = 10
const MAX_IMAGE_PREVIEW_BYTES = 5 * 1024 * 1024

export interface SendOptions {
  signal: AbortSignal
  followRedirects: boolean
  verifyTls: boolean
  /** Extra header names to drop when a redirect leaves the original origin. */
  secretHeaders?: string[]
}

function headerObject(headers: [string, string][]): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {}
  const names = new Map<string, string>()
  for (const [name, value] of headers) {
    const existing = names.get(name.toLowerCase())
    if (existing === undefined) {
      names.set(name.toLowerCase(), name)
      result[name] = value
    } else {
      result[existing] = [result[existing]!, value].flat()
    }
  }
  return result
}

function exchange(request: PreparedRequest, options: SendOptions): Promise<http.IncomingMessage> {
  const { url, method, body } = request
  const headers = headerObject(request.headers)
  if (body !== undefined) headers['Content-Length'] = String(body.length)

  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http
    const outgoing = transport.request(
      url,
      { method, headers, signal: options.signal, rejectUnauthorized: options.verifyTls },
      resolve
    )
    outgoing.on('error', reject)
    outgoing.end(body)
  })
}

function decoded(response: http.IncomingMessage): Readable {
  const encoding = response.headers['content-encoding']?.trim().toLowerCase()
  const decoder =
    encoding === 'gzip'
      ? createGunzip()
      : encoding === 'deflate'
        ? createInflate()
        : encoding === 'br'
          ? createBrotliDecompress()
          : null
  if (!decoder) return response
  response.on('error', (error) => decoder.destroy(error))
  response.on('aborted', () => decoder.destroy(new RequestFailure('NETWORK', 'Response cut off.')))
  return response.pipe(decoder)
}

async function readBody(
  response: http.IncomingMessage,
  signal: AbortSignal
): Promise<{ data: Buffer; truncated: boolean }> {
  // A 204, 304 or empty reply may still claim to be compressed.
  let received = 0
  const stream = decoded(response)
  if (stream !== response) response.on('data', (chunk: Buffer) => (received += chunk.length))
  const abort = (): void => void stream.destroy(signal.reason as Error)
  signal.addEventListener('abort', abort, { once: true })
  const chunks: Buffer[] = []
  let size = 0
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      const room = MAX_BODY_BYTES - size
      chunks.push(chunk.length > room ? chunk.subarray(0, room) : chunk)
      size += Math.min(chunk.length, room)
      // Leaving the loop destroys the stream, which stops the download.
      if (chunk.length > room) return { data: Buffer.concat(chunks), truncated: true }
    }
  } catch (error) {
    const empty = stream !== response && received === 0 && response.complete
    if (!empty || signal.aborted) throw error
  } finally {
    signal.removeEventListener('abort', abort)
    if (stream !== response && !response.complete) response.destroy()
  }
  return { data: Buffer.concat(chunks), truncated: false }
}

function decodeText(data: Buffer, contentType: string): { body: string; isBinary: boolean } {
  if (data.subarray(0, 8000).includes(0) && !/utf-16/i.test(contentType)) {
    return { body: '', isBinary: true }
  }
  const charset = /charset="?([^";\s]+)/i.exec(contentType)?.[1] ?? 'utf-8'
  try {
    return { body: new TextDecoder(charset).decode(data), isBinary: false }
  } catch {
    return { body: new TextDecoder().decode(data), isBinary: false }
  }
}

function redirectTarget(
  request: PreparedRequest,
  status: number,
  location: string,
  secretHeaders: string[]
): PreparedRequest {
  let url: URL
  try {
    url = new URL(location, request.url)
  } catch {
    throw new RequestFailure('INVALID_URL', 'The server redirected to an invalid URL.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new RequestFailure('INVALID_URL', 'The server redirected to a non-HTTP URL.')
  }

  let { method, body, headers } = request
  if (status === 303 || ((status === 301 || status === 302) && method === 'POST')) {
    method = 'GET'
    body = undefined
    headers = headers.filter(([name]) => name.toLowerCase() !== 'content-type')
  }
  // Credentials must not follow a redirect to somewhere else.
  if (url.origin !== request.url.origin) {
    const drop = new Set(secretHeaders.map((n) => n.toLowerCase()))
    headers = headers.filter(
      ([name]) => !SECRET_HEADER.test(name) && !drop.has(name.toLowerCase())
    )
  }
  headers = headers.filter(([name]) => name.toLowerCase() !== 'host')
  return { method, url, body, headers }
}

export interface Exchange {
  response: HttpResponse
  /** The received bytes, kept in main for saving to disk. */
  data: Buffer
}

function imagePreview(data: Buffer, contentType: string, truncated: boolean): string | undefined {
  const type = /^image\/[a-z0-9.+-]+/i.exec(contentType.trim())?.[0]
  if (!type || truncated || data.length > MAX_IMAGE_PREVIEW_BYTES) return undefined
  return `data:${type.toLowerCase()};base64,${data.toString('base64')}`
}

export async function sendHttp(
  initial: PreparedRequest,
  options: SendOptions
): Promise<Exchange> {
  const started = performance.now()
  let request = initial

  for (let redirects = 0; ; redirects++) {
    options.signal.throwIfAborted()
    const response = await exchange(request, options)
    const status = response.statusCode ?? 0
    const location = response.headers.location

    if (options.followRedirects && location && [301, 302, 303, 307, 308].includes(status)) {
      response.destroy()
      if (redirects >= MAX_REDIRECTS) {
        throw new RequestFailure('TOO_MANY_REDIRECTS', 'Too many redirects.')
      }
      request = redirectTarget(request, status, location, options.secretHeaders ?? [])
      continue
    }

    const { data, truncated } = await readBody(response, options.signal)
    const headers: [string, string][] = []
    for (let i = 0; i < response.rawHeaders.length; i += 2) {
      headers.push([response.rawHeaders[i]!, response.rawHeaders[i + 1]!])
    }
    const contentType = response.headers['content-type'] ?? ''
    return {
      data,
      response: {
        status,
        statusText: response.statusMessage ?? '',
        headers,
        ...decodeText(data, contentType),
        imagePreview: imagePreview(data, contentType, truncated),
        size: data.length,
        truncated,
        timeMs: Math.round(performance.now() - started),
        finalUrl: request.url.toString(),
        redirects
      }
    }
  }
}
