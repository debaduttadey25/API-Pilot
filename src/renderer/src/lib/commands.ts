import { Code, Upload, Columns2, FilePlus, FolderPlus, Link, Save, PanelLeft, RotateCcw, Search, SendHorizontal, Settings, X, type LucideIcon } from 'lucide-react'
import { newCollection, newRequest, saveRequest } from '@/actions/library.actions'
import { openCurl, openImport } from '@/actions/transfer.actions'
import { closeTab, cycleTab } from '@/actions/tab.actions'
import { useRequestStore } from '@/stores/request.store'
import { useUiStore } from '@/stores/ui.store'
import { openResponseSearch } from './editor'
import { URL_INPUT_ID } from './layout'
import { SECTIONS } from './sections'
import type { Shortcut } from './shortcuts'

export interface Command {
  id: string
  label: string
  icon: LucideIcon
  shortcut?: Shortcut
  run: () => void
  /** Shortcut only: the palette would take focus back after running it. */
  hidden?: boolean
  /** Inside a code editor the keys keep their editor meaning. */
  yieldsToEditor?: boolean
}

const ui = () => useUiStore.getState()

/** One registry drives both the command palette and the keyboard shortcuts. */
export const COMMANDS: readonly Command[] = [
  {
    id: 'send-request',
    label: 'Send request',
    icon: SendHorizontal,
    shortcut: { key: 'Enter' },
    run: () => void useRequestStore.getState().send()
  },
  { id: 'new-request', label: 'New request', icon: FilePlus, shortcut: { key: 'n' }, run: newRequest },
  { id: 'new-tab', label: 'New tab', icon: FilePlus, shortcut: { key: 't' }, hidden: true, run: newRequest },
  { id: 'close-tab', label: 'Close tab', icon: X, shortcut: { key: 'w' }, run: () => closeTab() },
  { id: 'next-tab', label: 'Next tab', icon: FilePlus, shortcut: { key: 'Tab' }, hidden: true, run: () => cycleTab(1) },
  { id: 'previous-tab', label: 'Previous tab', icon: FilePlus, shortcut: { key: 'Tab', shift: true }, hidden: true, run: () => cycleTab(-1) },
  {
    id: 'save-request',
    label: 'Save request',
    icon: Save,
    shortcut: { key: 's' },
    run: () => void saveRequest()
  },
  {
    id: 'new-collection',
    label: 'New collection',
    icon: FolderPlus,
    shortcut: { key: 'n', shift: true },
    run: newCollection
  },
  { id: 'import', label: 'Import Postman collection or cURL', icon: Upload, run: openImport },
  { id: 'copy-curl', label: 'Copy request as cURL', icon: Code, run: openCurl },
  {
    id: 'cancel-request',
    label: 'Cancel request',
    icon: X,
    run: () => void useRequestStore.getState().cancel()
  },
  {
    id: 'search-response',
    label: 'Search in response',
    icon: Search,
    shortcut: { key: 'f' },
    hidden: true,
    yieldsToEditor: true,
    run: () => {
      if (openResponseSearch()) return
      ui().setResponseTab('pretty')
      requestAnimationFrame(() => openResponseSearch())
    }
  },
  {
    id: 'focus-url',
    label: 'Focus URL',
    icon: Link,
    shortcut: { key: 'l' },
    hidden: true,
    run: () => {
      const input = document.getElementById(URL_INPUT_ID) as HTMLInputElement | null
      input?.focus()
      input?.select()
    }
  },
  ...SECTIONS.map(
    (section): Command => ({
      id: `show-${section.id}`,
      label: `Show ${section.label}`,
      icon: section.icon,
      shortcut: section.id === 'history' ? { key: 'h' } : undefined,
      run: () => ui().showSection(section.id)
    })
  ),
  {
    id: 'toggle-sidebar',
    label: 'Toggle sidebar',
    icon: PanelLeft,
    shortcut: { key: 'b' },
    run: () => ui().toggleSidebar()
  },
  {
    id: 'toggle-split',
    label: 'Toggle request/response split direction',
    icon: Columns2,
    run: () => ui().toggleSplit()
  },
  { id: 'reset-layout', label: 'Reset layout', icon: RotateCcw, run: () => ui().resetLayout() },
  {
    id: 'open-settings',
    label: 'Open settings',
    icon: Settings,
    shortcut: { key: ',' },
    run: () => ui().setDialog('settings')
  }
]

export const SEARCH_SHORTCUT: Shortcut = { key: 'k' }
