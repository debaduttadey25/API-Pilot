import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveInside } from '../../src/main/security/paths'
import { contentSecurityPolicy, isTrustedUrl } from '../../src/main/security/policy'

describe('isTrustedUrl', () => {
  it('accepts the app origin only', () => {
    expect(isTrustedUrl('app://api-pilot/index.html')).toBe(true)
    expect(isTrustedUrl('app://other/index.html')).toBe(false)
    expect(isTrustedUrl('https://example.com')).toBe(false)
    expect(isTrustedUrl('file:///C:/x.html')).toBe(false)
    expect(isTrustedUrl('not a url')).toBe(false)
  })

  it('accepts the dev server only when one is configured', () => {
    expect(isTrustedUrl('http://localhost:5173/')).toBe(false)
    expect(isTrustedUrl('http://localhost:5173/', 'http://localhost:5173')).toBe(true)
    expect(isTrustedUrl('http://localhost:9999/', 'http://localhost:5173')).toBe(false)
  })
})

describe('resolveInside', () => {
  const root = resolve('out/renderer')

  it('maps files under the root', () => {
    expect(resolveInside(root, '/assets/a.js')).toBe(join(root, 'assets', 'a.js'))
  })

  it('rejects traversal and malformed paths', () => {
    expect(resolveInside(root, '/%2e%2e%2fmain/index.js')).toBeNull()
    expect(resolveInside(root, '/..%5C..%5Cpackage.json')).toBe(
      process.platform === 'win32' ? null : join(root, '..\\..\\package.json')
    )
    expect(resolveInside(root, '/%E0%A4%A')).toBeNull()
    expect(resolveInside(root, '/a%00b')).toBeNull()
    expect(resolveInside(root, '/')).toBeNull()
  })
})

describe('contentSecurityPolicy', () => {
  it('forbids inline and remote script in production', () => {
    expect(contentSecurityPolicy(false)).toContain("script-src 'self';")
  })
})
