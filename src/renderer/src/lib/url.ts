import type { KeyValue } from '@shared/request'
import { newRow } from './request'

interface UrlParts {
  base: string
  query: string
  hash: string
}

function split(url: string): UrlParts {
  const hashAt = url.indexOf('#')
  const hash = hashAt < 0 ? '' : url.slice(hashAt)
  const rest = hashAt < 0 ? url : url.slice(0, hashAt)
  const queryAt = rest.indexOf('?')
  return queryAt < 0
    ? { base: rest, query: '', hash }
    : { base: rest.slice(0, queryAt), query: rest.slice(queryAt + 1), hash }
}

// Only the characters that would change how the query splits are escaped;
// everything else stays as typed and is encoded when the request is sent.
const escapeValue = (v: string): string => v.replaceAll('&', '%26').replaceAll('#', '%23')
const escapeKey = (k: string): string => escapeValue(k).replaceAll('=', '%3D')
const unescape = (v: string): string =>
  v.replace(/%26/g, '&').replace(/%23/g, '#').replace(/%3D/gi, '=')

/** Rows that are not written into the URL: switched off, or not filled in yet. */
const isDetached = (row: KeyValue): boolean => !row.enabled || (!row.key && !row.value)

export function urlWithParams(url: string, params: KeyValue[]): string {
  const { base, hash } = split(url)
  const query = params
    .filter((row) => !isDetached(row))
    .map((row) => escapeKey(row.key) + (row.value ? `=${escapeValue(row.value)}` : ''))
    .join('&')
  return base + (query ? `?${query}` : '') + hash
}

/** Re-reads the query after the URL was edited, keeping detached rows where they were. */
export function paramsFromUrl(url: string, previous: KeyValue[]): KeyValue[] {
  const parsed = split(url)
    .query.split('&')
    .filter(Boolean)
    .map((segment) => {
      const at = segment.indexOf('=')
      return at < 0
        ? { key: unescape(segment), value: '' }
        : { key: unescape(segment.slice(0, at)), value: unescape(segment.slice(at + 1)) }
    })

  const result: KeyValue[] = []
  let next = 0
  for (const row of previous) {
    if (isDetached(row)) result.push(row)
    else if (next < parsed.length) result.push({ ...row, ...parsed[next++]! })
  }
  for (const pair of parsed.slice(next)) result.push({ ...newRow(), ...pair })
  return result
}
