import { newDraft, newRow, redact, row } from './draft'
import { HTTP_METHODS, requestDraftSchema, type HttpMethod, type KeyValue, type RequestDraft } from './request'
import { paramsFromUrl, urlWithParams } from './url'

export type TransferNode =
  | { kind: 'folder'; name: string; items: TransferNode[] }
  | { kind: 'request'; name: string; draft: RequestDraft }

export interface TransferCollection {
  name: string
  items: TransferNode[]
  variables: { name: string; value: string; secret: boolean; enabled: boolean }[]
  warnings: string[]
}

const SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
const MAX_DEPTH = 20
const MAX_REQUESTS = 2000

type Json = Record<string, unknown>
const object = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {})
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : [])
const text = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : ''
const named = (v: unknown, fallback: string): string => text(v).trim().slice(0, 100) || fallback

const pairs = (v: unknown): KeyValue[] =>
  list(v).map((p) => row(text(p.key), text(p.value), p.disabled !== true))

// ---------------------------------------------------------------- import

function readUrl(source: unknown): { url: string; params: KeyValue[] } {
  if (typeof source === 'string') return { url: source, params: paramsFromUrl(source, []) }
  const u = object(source)
  const join = (v: unknown, separator: string): string =>
    Array.isArray(v) ? v.map(text).join(separator) : text(v)
  let url =
    text(u.raw) ||
    (u.protocol ? `${text(u.protocol)}://` : '') +
      join(u.host, '.') +
      (u.port ? `:${text(u.port)}` : '') +
      (u.path ? `/${join(u.path, '/')}` : '')

  for (const variable of list(u.variable)) {
    const key = text(variable.key)
    if (!key) continue
    const value = text(variable.value) || `{{${key}}}`
    url = url.split(/(?=[/?#])/).map((part) => (part === `/:${key}` ? `/${value}` : part)).join('')
  }

  if (!Array.isArray(u.query)) return { url, params: paramsFromUrl(url, []) }
  const params = pairs(u.query)
  return { url: urlWithParams(url, params), params }
}

/** v2.1 lists settings as {key, value}; v2.0 uses a plain object. */
function readAuth(auth: Json, warn: (message: string) => void): RequestDraft['auth'] {
  const result = newDraft().auth
  const type = text(auth.type)
  const settings = auth[type]
  const get = (key: string): string =>
    Array.isArray(settings)
      ? text(list(settings).find((s) => s.key === key)?.value)
      : text(object(settings)[key])

  if (type === 'bearer') return { ...result, type, bearerToken: get('token') }
  if (type === 'basic') return { ...result, type, username: get('username'), password: get('password') }
  if (type === 'apikey') {
    const apiKeyIn = get('in') === 'query' ? 'query' : 'header'
    return { ...result, type, apiKeyName: get('key'), apiKeyValue: get('value'), apiKeyIn }
  }
  if (type === 'oauth2' && get('accessToken')) {
    warn('OAuth 2.0 was imported as a bearer token.')
    return { ...result, type: 'bearer', bearerToken: get('accessToken') }
  }
  if (type && type !== 'noauth') warn(`"${type}" authorization is not supported.`)
  return result
}

function readBody(source: unknown, headers: KeyValue[], warn: (m: string) => void): RequestDraft['body'] {
  const body = newDraft().body
  const b = object(source)
  if (b.mode === 'raw' && text(b.raw)) {
    const raw = text(b.raw)
    const language = text(object(object(b.options).raw).language)
    const isJson =
      language === 'json' ||
      headers.some((h) => h.key.toLowerCase() === 'content-type' && h.value.includes('json')) ||
      (!language && /^\s*[[{]/.test(raw))
    return isJson ? { ...body, type: 'json', json: raw } : { ...body, type: 'text', text: raw }
  }
  if (b.mode === 'urlencoded') return { ...body, type: 'urlencoded', urlencoded: pairs(b.urlencoded) }
  if (b.mode === 'formdata') {
    const multipart = list(b.formdata).map((f) => {
      const file = f.type === 'file'
      // Never attach a local file just because an imported document names one.
      if (file) warn('Files in form data have to be chosen again.')
      return {
        ...newRow(),
        key: text(f.key),
        value: file ? '' : text(f.value),
        enabled: f.disabled !== true,
        kind: file ? ('file' as const) : ('text' as const)
      }
    })
    return { ...body, type: 'multipart', multipart }
  }
  if (b.mode === 'graphql') {
    const graphql = object(b.graphql)
    let variables: unknown = {}
    try {
      variables = JSON.parse(text(graphql.variables) || '{}')
    } catch {
      warn('GraphQL variables that were not valid JSON were left out.')
    }
    const json = JSON.stringify({ query: text(graphql.query), variables }, null, 2)
    return { ...body, type: 'json', json }
  }
  if (b.mode === 'file') warn('Binary file bodies are not supported.')
  return body
}

const script = (events: unknown, listen: string): string => {
  const exec = object(list(events).find((e) => e.listen === listen)?.script).exec
  return Array.isArray(exec) ? exec.map(text).join('\n') : text(exec)
}

/** Scripts can read variables and send them anywhere, so they are only kept when asked for. */
export function fromPostman(source: unknown, includeScripts = false): TransferCollection {
  const root = object(source)
  const info = object(root.info)
  if (!Array.isArray(root.item) || !text(info.name)) {
    throw new Error('That file is not a Postman collection (v2.0 or v2.1).')
  }
  const warnings = new Set<string>()
  const warn = (message: string): void => void warnings.add(message)
  let count = 0
  let scripted = 0

  const scriptsNotice = (node: Json): void => {
    if (script(node.event, 'prerequest').trim() || script(node.event, 'test').trim()) {
      warn('Scripts on the collection or on folders were not imported.')
    }
  }

  function walk(items: unknown, inherited: Json, depth: number): TransferNode[] {
    return list(items).flatMap((item): TransferNode[] => {
      if (Array.isArray(item.item)) {
        if (depth >= MAX_DEPTH) {
          warn('Folders nested too deeply were left out.')
          return []
        }
        scriptsNotice(item)
        const auth = item.auth ? object(item.auth) : inherited
        return [{ kind: 'folder', name: named(item.name, 'Folder'), items: walk(item.item, auth, depth + 1) }]
      }

      const request = typeof item.request === 'string' ? { url: item.request } : object(item.request)
      const name = named(item.name, 'Request')
      const method = text(request.method).toUpperCase() || 'GET'
      if (!(HTTP_METHODS as readonly string[]).includes(method)) {
        warn(`"${name}" was skipped: ${method} is not supported.`)
        return []
      }
      if (++count > MAX_REQUESTS) {
        warn(`Only the first ${MAX_REQUESTS} requests were imported.`)
        return []
      }

      const draft = newDraft()
      draft.method = method as HttpMethod
      Object.assign(draft, readUrl(request.url))
      draft.headers = pairs(request.header)
      draft.auth = readAuth(request.auth ? object(request.auth) : inherited, warn)
      draft.body = readBody(request.body, draft.headers, warn)
      const pre = script(item.event, 'prerequest')
      const post = script(item.event, 'test')
      if (pre.trim() || post.trim()) scripted++
      if (includeScripts) Object.assign(draft, { preRequestScript: pre, testScript: post })
      const behaviour = object(item.protocolProfileBehavior)
      if (behaviour.followRedirects === false) draft.options.followRedirects = false

      if (!requestDraftSchema.safeParse(draft).success) {
        warn(`"${name}" was skipped because it is too large.`)
        return []
      }
      return [{ kind: 'request', name, draft }]
    })
  }

  scriptsNotice(root)
  const items = walk(root.item, object(root.auth), 0)
  if (scripted) {
    const which = `${scripted} request${scripted === 1 ? ' has' : 's have'} scripts`
    warn(
      includeScripts
        ? `${which}. They can read your variables and send them anywhere, so read them before sending.`
        : `${which}, which were left out. If you trust this file, import it again with scripts.`
    )
  }
  return {
    name: named(info.name, 'Imported'),
    items,
    variables: list(root.variable)
      .filter((v) => text(v.key))
      .map((v) => ({
        name: text(v.key).replace(/[{}]/g, '').slice(0, 120),
        value: text(v.value).slice(0, 100_000),
        secret: v.type === 'secret',
        enabled: v.disabled !== true
      })),
    warnings: [...warnings]
  }
}

// ---------------------------------------------------------------- export

const toPairs = (rows: KeyValue[]) =>
  rows
    .filter((r) => r.key || r.value)
    .map((r) => ({ key: r.key, value: r.value, ...(r.enabled ? {} : { disabled: true }) }))

const settings = (values: Record<string, string>) =>
  Object.entries(values).map(([key, value]) => ({ key, value, type: 'string' }))

function writeAuth(auth: RequestDraft['auth']): Json {
  switch (auth.type) {
    case 'bearer':
      return { type: 'bearer', bearer: settings({ token: auth.bearerToken }) }
    case 'basic':
      return { type: 'basic', basic: settings({ username: auth.username, password: auth.password }) }
    case 'apikey':
      return {
        type: 'apikey',
        apikey: settings({ key: auth.apiKeyName, value: auth.apiKeyValue, in: auth.apiKeyIn })
      }
    default:
      return { type: 'noauth' }
  }
}

function writeBody(body: RequestDraft['body']): Json | undefined {
  switch (body.type) {
    case 'json':
    case 'text':
      return {
        mode: 'raw',
        raw: body[body.type],
        options: { raw: { language: body.type === 'json' ? 'json' : 'text' } }
      }
    case 'urlencoded':
      return { mode: 'urlencoded', urlencoded: toPairs(body.urlencoded) }
    case 'multipart':
      return {
        mode: 'formdata',
        formdata: body.multipart.map((f) => ({
          key: f.key,
          ...(f.kind === 'file' ? { type: 'file', src: [] } : { type: 'text', value: f.value }),
          ...(f.enabled ? {} : { disabled: true })
        }))
      }
    default:
      return undefined
  }
}

function writeNode(node: TransferNode, includeSecrets: boolean): Json {
  if (node.kind === 'folder') {
    return { name: node.name, item: node.items.map((i) => writeNode(i, includeSecrets)) }
  }
  const draft = includeSecrets ? node.draft : redact(node.draft, '')
  const query = toPairs(draft.params)
  const event = (
    [
      ['prerequest', draft.preRequestScript],
      ['test', draft.testScript]
    ] as const
  )
    .filter(([, code]) => code.trim())
    .map(([listen, code]) => ({
      listen,
      script: { type: 'text/javascript', exec: code.split('\n') }
    }))
  const body = writeBody(draft.body)

  return {
    name: node.name,
    ...(event.length ? { event } : {}),
    ...(draft.options.followRedirects ? {} : { protocolProfileBehavior: { followRedirects: false } }),
    request: {
      method: draft.method,
      header: toPairs(draft.headers),
      url: { raw: draft.url, ...(query.length ? { query } : {}) },
      auth: writeAuth(draft.auth),
      ...(body ? { body } : {})
    }
  }
}

export function toPostman(name: string, items: TransferNode[], includeSecrets: boolean): Json {
  return {
    info: { _postman_id: crypto.randomUUID(), name, schema: SCHEMA },
    item: items.map((item) => writeNode(item, includeSecrets))
  }
}
