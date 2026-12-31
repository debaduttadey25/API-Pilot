import { useEffect } from 'react'
import { COMMANDS, SEARCH_SHORTCUT } from '@/lib/commands'
import { matchesShortcut } from '@/lib/shortcuts'
import { useUiStore } from '@/stores/ui.store'

export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat) return
      const { dialog, setDialog } = useUiStore.getState()

      if (matchesShortcut(event, SEARCH_SHORTCUT)) {
        event.preventDefault()
        event.stopPropagation()
        setDialog(dialog === 'search' ? null : 'search')
        return
      }
      // An open dialog owns the keyboard.
      if (dialog) return

      const command = COMMANDS.find((c) => c.shortcut && matchesShortcut(event, c.shortcut))
      if (!command) return
      if (command.yieldsToEditor && (event.target as Element).closest?.('.cm-editor')) return
      event.preventDefault()
      // Keeps editors from also acting on it (CodeMirror binds Ctrl+Enter).
      event.stopPropagation()
      command.run()
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
}
