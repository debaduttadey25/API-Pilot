import { newDraft, newRow, row } from './draft'
import { HTTP_METHODS, type HttpMethod, type RequestDraft } from './request'
import { paramsFromUrl } from './url'

export type Shell = 'bash' | 'cmd'

export const looksLikeCurl = (text: string): boolean => /^\s*(\$\s+)?curl(\.exe)?\s/i.test(text)

// ---------------------------------------------------------------- reading

const ANSI: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"' }

/** Splits a POSIX shell command. Nothing is expanded or executed. */
function splitBash(input: string): string[] {
  const words: string[] = []
  let word: string | null = null
  let i = 0
  const add = (text: string): void => void (word = (word ?? '') + text)
  const unterminated = new Error('The command has an unclosed quote.')

  while (i < input.length) {
    const c = input[i]!
    const next = input[i + 1] ?? ''
    if (/\s/.test(c)) {
      if (word !== null) words.push(word)
      word = null
      i++
    } else if ((c === '\\' || c === '`') && /^\r?\n/.test(input.slice(i + 1))) {
      i += next === '\r' ? 3 : 2
    } else if (c === '\\') {
      add(next)
      i += 2
    } else if (c === '$' && next === "'") {
      add('')
      for (i += 2; input[i] !== "'"; i++) {
        if (i >= input.length) throw unterminated
        if (input[i] !== '\\') {
          add(input[i]!)
          continue
        }
        const hex = /^(?:x([0-9a-f]{2})|u([0-9a-f]{4}))/i.exec(input.slice(i + 1))
        if (hex) {
          add(String.fromCharCode(parseInt(hex[1] ?? hex[2]!, 16)))
          i += hex[0].length
        } else add(ANSI[input[++i]!] ?? `\\${input[i]}`)
      }
      i++
    } else if (c === "'") {
      const end = input.indexOf("'", i + 1)
      if (end < 0) throw unterminated
      add(input.slice(i + 1, end))
      i = end + 1
    } else if (c === '"') {
      add('')
      for (i++; input[i] !== '"'; i++) {
        if (i >= input.length) throw unterminated
        const escaped = input[i + 1] ?? ''
        if (input[i] === '\\' && '$`"\\\n'.includes(escaped)) {
          i++
          if (escaped !== '\n') add(escaped)
        } else add(input[i]!)
      }
      i++
    } else {
      add(c)
      i++
    }
  }
  if (word !== null) words.push(word)
  return words
}

/** Windows cmd: remove caret escapes, then apply the C runtime's quoting rules. */
function splitCmd(input: string): string[] {
  const text = input
    .replace(/\r\n/g, '\n')
    .replace(/\^\n\n/g, '\n')
    .replace(/\^\n/g, '')
    .replace(/\^([\s\S])/g, '$1')
  const words: string[] = []
  let word: string | null = null
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === '\\') {
      let count = 1
      while (text[i + count] === '\\') count++
      const beforeQuote = text[i + count] === '"'
      word = (word ?? '') + '\\'.repeat(beforeQuote ? Math.floor(count / 2) : count)
      i += count - 1
      if (beforeQuote && count % 2 === 1) {
        word += '"'
        i++
      }
    } else if (c === '"') {
      quoted = !quoted
      word ??= ''
    } else if (/\s/.test(c) && !quoted) {
      if (word !== null) words.push(word)
      word = null
    } else word = (word ?? '') + c
  }
  if (quoted) throw new Error('The command has an unclosed quote.')
  if (word !== null) words.push(word)
  return words
}

const SHORT: Record<string, string> = {
  X: 'request', H: 'header', d: 'data', u: 'user', A: 'user-agent', e: 'referer', b: 'cookie',
  F: 'form', m: 'max-time', G: 'get', I: 'head', k: 'insecure', T: 'upload-file',
  o: 'output', w: 'write-out', x: 'proxy', D: 'dump-header', c: 'cookie-jar', E: 'cert',
  K: 'config', r: 'range', C: 'continue-at', U: 'proxy-user', Y: 'speed-limit', y: 'speed-time',
  z: 'time-cond'
}
const DATA = ['data', 'data-raw', 'data-binary', 'data-ascii', 'data-urlencode', 'json']
/** Understood, and followed by a value. */
const USED = [...DATA, 'request', 'header', 'user', 'user-agent', 'referer', 'cookie', 'form',
  'form-string', 'max-time', 'url']
/** Followed by a value that has no equivalent here. */
const DROPPED = ['output', 'write-out', 'proxy', 'dump-header', 'cookie-jar', 'cert', 'config',
  'range', 'continue-at', 'proxy-user', 'speed-limit', 'speed-time', 'time-cond', 'upload-file',
  'connect-timeout', 'retry', 'retry-delay', 'cacert', 'key', 'resolve', 'max-redirs',
  'interface', 'connect-to', 'unix-socket']
/** Harmless to ignore without saying so. */
const QUIET = ['silent', 'show-error', 'verbose', 'include', 'compressed', 'location', 'globoff',
  'fail', 'no-buffer', 'progress-bar', 's', 'S', 'v', 'i', 'L', 'g', 'f', 'N', '#']

function options(words: string[]): { name: string; value: string }[] {
  const found: { name: string; value: string }[] = []
  const takesValue = (name: string): boolean => USED.includes(name) || DROPPED.includes(name)
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!
    if (word.startsWith('--') && word.length > 2) {
      const name = word.slice(2)
      found.push({ name, value: takesValue(name) ? (words[++i] ?? '') : '' })
    } else if (word.startsWith('-') && word.length > 1) {
      for (let j = 1; j < word.length; j++) {
        const name = SHORT[word[j]!] ?? word[j]!
        if (takesValue(name)) {
          found.push({ name, value: word.slice(j + 1) || (words[++i] ?? '') })
          break
        }
        found.push({ name, value: '' })
      }
    } else found.push({ name: 'url', value: word })
  }
  return found
}

function formRows(data: string) {
  const decode = (part: string): string => decodeURIComponent(part.replace(/\+/g, ' '))
  return data
    .split('&')
    .filter(Boolean)
    .map((pair) => {
      const at = pair.indexOf('=')
      return at < 0
        ? row(decode(pair), '')
        : row(decode(pair.slice(0, at)), decode(pair.slice(at + 1)))
    })
}

const isJson = (text: string): boolean => {
  try {
    return typeof JSON.parse(text) === 'object'
  } catch {
    return false
  }
}

export function parseCurl(command: string): { draft: RequestDraft; warnings: string[] } {
  const text = command.trim().replace(/^\$\s+/, '')
  const words = /\^"|\^\r?\n/.test(text) ? splitCmd(text) : splitBash(text)
  if (!/^curl(\.exe)?$/i.test(words[0] ?? '')) throw new Error('Paste a command that starts with curl.')

  const draft = newDraft()
  const warnings: string[] = []
  const data: string[] = []
  let method = ''
  let url = ''
  let asQuery = false
  let json = false

  const header = (key: string, value: string): void => void draft.headers.push(row(key, value))

  for (const { name, value } of options(words.slice(1))) {
    if (name === 'url') {
      if (url) warnings.push('Only the first URL was imported.')
      else url = value
    } else if (name === 'request') method = value.toUpperCase()
    else if (name === 'header') {
      if (value.startsWith('@')) warnings.push('Headers read from a file were not imported.')
      else {
        const match = /^([^:;]+)(?::\s*([\s\S]*)|;)$/.exec(value)
        // "Name:" with nothing after it tells curl to remove a header.
        if (match && match[2] !== '') header(match[1]!.trim(), match[2] ?? '')
      }
    } else if (DATA.includes(name)) {
      json ||= name === 'json'
      const fromFile =
        name === 'data-urlencode' ? /^[^=]*@/.test(value) : name !== 'data-raw' && value.startsWith('@')
      if (fromFile) warnings.push('Body data read from a file was not imported.')
      else if (name === 'data-urlencode') {
        const at = value.indexOf('=')
        const key = at > 0 ? `${value.slice(0, at)}=` : ''
        data.push(key + encodeURIComponent(value.slice(at + 1)))
      } else data.push(value)
    } else if (name === 'form' || name === 'form-string') {
      const at = value.indexOf('=')
      if (at < 0) continue
      const content = value.slice(at + 1)
      const file = name === 'form' && /^[@<]/.test(content)
      if (file) warnings.push(`Choose the file for "${value.slice(0, at)}" again.`)
      draft.body.type = 'multipart'
      draft.body.multipart.push({
        ...newRow(),
        key: value.slice(0, at),
        value: file ? '' : content,
        kind: file ? 'file' : 'text'
      })
    } else if (name === 'user') {
      const at = value.indexOf(':')
      draft.auth.type = 'basic'
      draft.auth.username = at < 0 ? value : value.slice(0, at)
      draft.auth.password = at < 0 ? '' : value.slice(at + 1)
    } else if (name === 'user-agent') header('User-Agent', value)
    else if (name === 'referer') header('Referer', value)
    else if (name === 'cookie') {
      if (value.includes('=')) header('Cookie', value)
      else warnings.push('Cookie files were not imported.')
    } else if (name === 'max-time') {
      const seconds = Number(value)
      if (seconds > 0) draft.options.timeoutMs = Math.min(Math.round(seconds * 1000), 600_000)
    } else if (name === 'get') asQuery = true
    else if (name === 'head') method = 'HEAD'
    else if (name === 'insecure') {
      draft.options.verifyTls = false
      warnings.push('SSL certificate checks are off for this request, as the command asked.')
    } else if (!QUIET.includes(name)) {
      warnings.push(`The option ${name.length > 1 ? '--' : '-'}${name} is not supported.`)
    }
  }

  if (!url) throw new Error('The command has no URL.')
  if (asQuery && data.length) {
    url += (url.includes('?') ? '&' : '?') + data.join('&')
    data.length = 0
  }
  const resolved = method || (data.length || draft.body.type === 'multipart' ? 'POST' : 'GET')
  if (!(HTTP_METHODS as readonly string[]).includes(resolved)) {
    throw new Error(`${resolved} requests are not supported.`)
  }
  draft.method = resolved as HttpMethod
  draft.url = url
  draft.params = paramsFromUrl(url, [])

  const bearer = draft.headers.findIndex(
    (h) => h.key.toLowerCase() === 'authorization' && /^bearer\s+/i.test(h.value)
  )
  if (bearer >= 0 && draft.auth.type === 'none') {
    draft.auth.type = 'bearer'
    draft.auth.bearerToken = draft.headers.splice(bearer, 1)[0]!.value.replace(/^bearer\s+/i, '')
  }

  if (data.length) {
    const joined = data.join('&')
    const at = draft.headers.findIndex((h) => h.key.toLowerCase() === 'content-type')
    const type = at < 0 ? '' : draft.headers[at]!.value.toLowerCase()
    const form = type.includes('x-www-form-urlencoded')
    const dropType = (exact: string): void => {
      if (type === exact) draft.headers.splice(at, 1)
    }
    if (json || type.includes('json') || (!type && isJson(joined))) {
      draft.body = { ...draft.body, type: 'json', json: joined }
      dropType('application/json')
    } else if ((form || !type) && /^[^=&\s]+=/.test(joined) && !/%(?![0-9a-f]{2})/i.test(joined)) {
      draft.body = { ...draft.body, type: 'urlencoded', urlencoded: formRows(joined) }
      dropType('application/x-www-form-urlencoded')
    } else {
      draft.body = { ...draft.body, type: 'text', text: joined }
      // curl's default, which this app would not otherwise send for raw text.
      if (!type) header('Content-Type', 'application/x-www-form-urlencoded')
    }
  }

  return { draft, warnings: [...new Set(warnings)] }
}

// ---------------------------------------------------------------- writing

const quoteBash = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`

/** C runtime quoting first, then a caret before everything cmd would act on. */
const quoteCmd = (value: string): string =>
  `"${value
    .replace(/\r?\n/g, ' ')
    .replace(/(\\*)"/g, '$1$1\\"')
    .replace(/(\\+)$/, '$1$1')}"`.replace(/[()%!^"<>&|]/g, '^$&')

function address(url: string): string {
  const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `http://${url}`
  if (full.includes('{{')) return full.replace(/ /g, '%20')
  try {
    return new URL(full).href
  } catch {
    return full
  }
}

/** The command for a draft whose variables and credentials are already dealt with. */
export function toCurl(draft: RequestDraft, shell: Shell): string {
  const quote = shell === 'bash' ? quoteBash : quoteCmd
  const { auth, body, options: config } = draft
  const lines: string[] = []
  const flag = (name: string, value?: string): void =>
    void lines.push(value === undefined ? name : `${name} ${quote(value)}`)

  const headers = draft.headers
    .filter((h) => h.enabled && h.key.trim())
    .map((h) => [h.key.trim(), h.value] as const)
    // Anything else is not a header name, and curl reads "@name" from a file.
    .filter(([key]) => /^[\w!#$%&'*+.^`|~{}-]+$/.test(key))
  const has = (name: string): boolean => headers.some(([k]) => k.toLowerCase() === name)

  let url = address(draft.url.trim())
  if (auth.type === 'bearer' && auth.bearerToken && !has('authorization')) {
    headers.push(['Authorization', `Bearer ${auth.bearerToken}`])
  }
  if (auth.type === 'apikey' && auth.apiKeyName) {
    if (auth.apiKeyIn === 'header') headers.push([auth.apiKeyName, auth.apiKeyValue])
    else {
      const pair = `${encodeURIComponent(auth.apiKeyName)}=${encodeURIComponent(auth.apiKeyValue)}`
      url += (url.includes('?') ? '&' : '?') + pair
    }
  }
  if (body.type === 'json' && !has('content-type')) headers.push(['Content-Type', 'application/json'])
  if (body.type === 'text' && !has('content-type')) headers.push(['Content-Type', 'text/plain'])

  const sendsBody = body.type !== 'none'
  lines.push('curl')
  if (draft.method !== 'GET' || sendsBody) lines[0] += ` -X ${draft.method}`
  if (/[[\]{}]/.test(url)) lines[0] += ' --globoff'
  lines[0] += ` ${quote(url)}`

  if (config.followRedirects) flag('--location')
  if (!config.verifyTls) flag('--insecure')
  if (config.timeoutMs) flag(`--max-time ${config.timeoutMs / 1000}`)
  if (auth.type === 'basic') flag('--user', `${auth.username}:${auth.password}`)
  for (const [key, value] of headers) flag('--header', value ? `${key}: ${value}` : `${key};`)

  if (body.type === 'json') flag('--data-raw', body.json)
  if (body.type === 'text') flag('--data-raw', body.text)
  for (const r of body.type === 'urlencoded' ? body.urlencoded : []) {
    if (r.enabled && r.key) flag('--data-urlencode', `${encodeURIComponent(r.key)}=${r.value}`)
  }
  for (const f of body.type === 'multipart' ? body.multipart : []) {
    if (!f.enabled || !f.key) continue
    if (f.kind === 'file') flag('--form', `${f.key}=@${f.fileName ?? 'path/to/file'}`)
    else flag('--form-string', `${f.key}=${f.value}`)
  }

  return lines.join(shell === 'bash' ? ' \\\n  ' : ' ^\n  ')
}
