export interface Shortcut {
  key: string
  shift?: boolean
}

type KeyInput = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>

/** Ctrl (Cmd on macOS) plus a key. Alt is excluded so AltGr typing never triggers. */
export function matchesShortcut(event: KeyInput, shortcut: Shortcut): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    event.shiftKey === (shortcut.shift ?? false) &&
    event.key.toLowerCase() === shortcut.key.toLowerCase()
  )
}

export function formatShortcut({ key, shift }: Shortcut): string {
  return ['Ctrl', shift ? 'Shift' : null, key.length === 1 ? key.toUpperCase() : key]
    .filter(Boolean)
    .join('+')
}
