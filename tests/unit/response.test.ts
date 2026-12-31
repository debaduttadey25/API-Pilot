import { describe, expect, it } from 'vitest'
import { suggestFileName } from '../../src/main/services/filename'
import { parseCookies } from '../../src/renderer/src/lib/cookies'
import { prettyJson } from '../../src/renderer/src/lib/prettyJson'

describe('prettyJson', () => {
  it('formats without changing any value', () => {
    expect(prettyJson('{"id":9007199254740993,"n":1.50,"s":"a,{b}\\"c","e":[]}')).toBe(
      '{\n  "id": 9007199254740993,\n  "n": 1.50,\n  "s": "a,{b}\\"c",\n  "e": []\n}'
    )
  })

  it('matches the standard formatter for ordinary documents', () => {
    const value = { a: [1, { b: null, c: true }], d: 'x y', f: {} }
    expect(prettyJson(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2))
  })

  it('rejects anything that is not JSON and copes with very long strings', () => {
    expect(prettyJson('<html>')).toBeNull()
    expect(prettyJson('{"a":1')).toBeNull()
    const long = 'z\\n'.repeat(2_000_000)
    expect(prettyJson(`["${long}"]`)).toContain(long)
  })
})

describe('parseCookies', () => {
  it('reads attributes and prefers Max-Age', () => {
    const cookies = parseCookies([
      ['Set-Cookie', 'a=1=2; Domain=x.test; Path=/; Secure; HttpOnly; SameSite=Strict'],
      ['set-cookie', 'b=; Expires=Wed, 01 Jan 2031 00:00:00 GMT; Max-Age=5'],
      ['set-cookie', 'broken'],
      ['content-type', 'text/plain']
    ])
    expect(cookies).toEqual([
      { name: 'a', value: '1=2', domain: 'x.test', path: '/', secure: true, httpOnly: true, sameSite: 'Strict' },
      { name: 'b', value: '', expires: 'in 5 s', secure: false, httpOnly: false }
    ])
  })
})

describe('suggestFileName', () => {
  const name = (disposition: string, url = 'http://h/api/users', type = 'application/json') =>
    suggestFileName(
      [['content-disposition', disposition], ['content-type', type]],
      url
    )

  it('uses the header, then the URL, then the content type', () => {
    expect(name('attachment; filename="report.csv"')).toBe('report.csv')
    expect(name('')).toBe('users.json')
    expect(name('', 'http://h/', 'application/octet-stream')).toBe('response.bin')
  })

  it('never lets a server choose a directory or a reserved name', () => {
    expect(name('attachment; filename="..\\..\\Startup\\x.bat"')).toBe('x.bat')
    expect(name("attachment; filename*=UTF-8''..%2F..%2Fetc.txt")).toBe('etc.txt')
    expect(name('attachment; filename="CON.txt"')).toBe('_CON.txt')
    expect(name('attachment; filename=".env"')).toBe('env.json')
  })
})
