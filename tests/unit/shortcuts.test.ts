import { describe, expect, it } from 'vitest'
import { formatShortcut, matchesShortcut } from '../../src/renderer/src/lib/shortcuts'

const press = (key: string, mods: Partial<Record<'ctrl' | 'meta' | 'shift' | 'alt', boolean>>) => ({
  key,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
  altKey: !!mods.alt
})

describe('matchesShortcut', () => {
  it('needs Ctrl or Cmd', () => {
    expect(matchesShortcut(press('k', { ctrl: true }), { key: 'k' })).toBe(true)
    expect(matchesShortcut(press('k', { meta: true }), { key: 'k' })).toBe(true)
    expect(matchesShortcut(press('k', {}), { key: 'k' })).toBe(false)
  })

  it('distinguishes Shift and ignores AltGr', () => {
    const newCollection = { key: 'n', shift: true }
    expect(matchesShortcut(press('N', { ctrl: true, shift: true }), newCollection)).toBe(true)
    expect(matchesShortcut(press('n', { ctrl: true }), newCollection)).toBe(false)
    expect(matchesShortcut(press('h', { ctrl: true, alt: true }), { key: 'h' })).toBe(false)
  })

  it('formats for display', () => {
    expect(formatShortcut({ key: 'n', shift: true })).toBe('Ctrl+Shift+N')
    expect(formatShortcut({ key: 'Enter' })).toBe('Ctrl+Enter')
  })
})
