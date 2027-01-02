import { describe, expect, it } from 'vitest'
import { paramsFromUrl, urlWithParams } from '../../src/renderer/src/lib/url'

const row = (key: string, value: string, enabled = true) => ({ id: key, key, value, enabled })

describe('URL and parameter sync', () => {
  it('reads parameters from the URL and keeps variables and the hash', () => {
    const rows = paramsFromUrl('{{BASE}}/u?a=1&b=x=y&flag#top', [])
    expect(rows.map((r) => [r.key, r.value])).toEqual([['a', '1'], ['b', 'x=y'], ['flag', '']])
    expect(urlWithParams('{{BASE}}/u?old=1#top', rows)).toBe('{{BASE}}/u?a=1&b=x=y&flag#top')
  })

  it('escapes only what would break the query', () => {
    const url = urlWithParams('http://h/p', [row('q', 'a&b #c')])
    expect(url).toBe('http://h/p?q=a%26b %23c')
    expect(paramsFromUrl(url, [])[0]).toMatchObject({ key: 'q', value: 'a&b #c' })
  })

  it('keeps disabled and blank rows in place while the URL is edited', () => {
    const previous = [row('a', '1'), row('off', '2', false), row('c', '3'), row('', '')]
    const next = paramsFromUrl('http://h?a=9&c=8&d=7', previous)
    expect(next.map((r) => [r.key, r.value])).toEqual([
      ['a', '9'], ['off', '2'], ['c', '8'], ['', ''], ['d', '7']
    ])
    expect(next[0]!.id).toBe('a')
    expect(urlWithParams('http://h', next)).toBe('http://h?a=9&c=8&d=7')
  })
})
