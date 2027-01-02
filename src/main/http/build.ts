import type { KeyValue, RequestDraft } from '../../shared/request'
import { RequestFailure } from './errors'

export interface FileContent {
  name: string
  data: Buffer
}

export interface PreparedRequest {
  method: string
  url: URL
  headers: [string, string][]
  body?: Buffer
}

export function parseUrl(raw: string): URL {
  const trimmed = raw.trim()
  if (!trimmed) throw new RequestFailure('INVALID_URL', 'Enter a URL.')
  // "localhost:8000/x" and "api.example.com" are common shorthand.
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    throw new RequestFailure('INVALID_URL', 'That is not a valid URL.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new RequestFailure('INVALID_URL', 'Only http and https URLs are supported.')
  }
  return url
}

const active = (rows: KeyValue[]): KeyValue[] => rows.filter((r) => r.enabled && r.key !== '')

function setHeader(headers: [string, string][], name: string, value: string): void {
  const lower = name.toLowerCase()
  for (let i = headers.length - 1; i >= 0; i--) {
    if (headers[i]![0].toLowerCase() === lower) headers.splice(i, 1)
  }
  headers.push([name, value])
}

function defaultHeader(headers: [string, string][], name: string, value: string): void {
  if (!headers.some(([n]) => n.toLowerCase() === name.toLowerCase())) headers.push([name, value])
}

const escapeQuoted = (value: string): string =>
  value.replace(/\r/g, '%0D').replace(/\n/g, '%0A').replace(/"/g, '%22')

function multipart(
  draft: RequestDraft,
  readFile: (token: string) => FileContent
): { body: Buffer; contentType: string } {
  const boundary = `----ApiPilot${crypto.randomUUID().replaceAll('-', '')}`
  const parts: Buffer[] = []
  for (const field of draft.body.multipart.filter((f) => f.enabled && f.key !== '')) {
    let disposition = `form-data; name="${escapeQuoted(field.key)}"`
    let type = ''
    let data: Buffer
    if (field.kind === 'file') {
      if (!field.fileToken) {
        throw new RequestFailure('FILE', `Choose a file for the field "${field.key}".`)
      }
      const file = readFile(field.fileToken)
      disposition += `; filename="${escapeQuoted(file.name)}"`
      type = 'Content-Type: application/octet-stream\r\n'
      data = file.data
    } else {
      data = Buffer.from(field.value)
    }
    parts.push(
      Buffer.from(`--${boundary}\r\nContent-Disposition: ${disposition}\r\n${type}\r\n`),
      data,
      Buffer.from('\r\n')
    )
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`))
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` }
}

/** Turns what the user edited into exactly what goes on the wire. */
export function prepareRequest(
  draft: RequestDraft,
  readFile: (token: string) => FileContent,
  userAgent: string
): PreparedRequest {
  const url = parseUrl(draft.url)
  const headers: [string, string][] = active(draft.headers).map((h) => [h.key.trim(), h.value])

  let body: Buffer | undefined
  let contentType: string | undefined
  switch (draft.body.type) {
    case 'json':
      if (draft.body.json.trim()) {
        try {
          JSON.parse(draft.body.json)
        } catch (error) {
          throw new RequestFailure(
            'INVALID_JSON',
            'The request body is not valid JSON.',
            (error as Error).message
          )
        }
      }
      body = Buffer.from(draft.body.json)
      contentType = 'application/json'
      break
    case 'text':
      body = Buffer.from(draft.body.text)
      contentType = 'text/plain; charset=utf-8'
      break
    case 'urlencoded':
      body = Buffer.from(
        new URLSearchParams(active(draft.body.urlencoded).map((r) => [r.key, r.value])).toString()
      )
      contentType = 'application/x-www-form-urlencoded'
      break
    case 'multipart': {
      const built = multipart(draft, readFile)
      body = built.body
      // The boundary must match the body, so a hand-written Content-Type cannot win.
      setHeader(headers, 'Content-Type', built.contentType)
      break
    }
  }
  if (contentType) defaultHeader(headers, 'Content-Type', contentType)

  const { auth } = draft
  if (auth.type === 'bearer' && auth.bearerToken) {
    setHeader(headers, 'Authorization', `Bearer ${auth.bearerToken.trim()}`)
  } else if (auth.type === 'basic') {
    const encoded = Buffer.from(`${auth.username}:${auth.password}`).toString('base64')
    setHeader(headers, 'Authorization', `Basic ${encoded}`)
  } else if (auth.type === 'apikey' && auth.apiKeyName) {
    if (auth.apiKeyIn === 'header') setHeader(headers, auth.apiKeyName, auth.apiKeyValue)
    else url.searchParams.append(auth.apiKeyName, auth.apiKeyValue)
  }

  if (url.username || url.password) {
    const encoded = Buffer.from(
      `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`
    ).toString('base64')
    defaultHeader(headers, 'Authorization', `Basic ${encoded}`)
    url.username = ''
    url.password = ''
  }

  defaultHeader(headers, 'User-Agent', userAgent)
  defaultHeader(headers, 'Accept', '*/*')
  defaultHeader(headers, 'Accept-Encoding', 'gzip, deflate, br')

  return { method: draft.method, url, headers, body }
}
