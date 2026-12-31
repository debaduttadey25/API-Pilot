import { Braces, FolderTree, History, Layers, type LucideIcon } from 'lucide-react'

export type SectionId = 'collections' | 'history' | 'environments' | 'variables'

export interface Section {
  id: SectionId
  label: string
  icon: LucideIcon
  emptyTitle: string
  emptyDescription: string
}

export const SECTIONS: readonly Section[] = [
  {
    id: 'collections',
    label: 'Collections',
    icon: FolderTree,
    emptyTitle: 'No collections',
    emptyDescription: 'Saved requests will be organised here in folders.'
  },
  {
    id: 'history',
    label: 'History',
    icon: History,
    emptyTitle: 'No history',
    emptyDescription: 'Requests you send will be listed here.'
  },
  {
    id: 'environments',
    label: 'Environments',
    icon: Layers,
    emptyTitle: 'No environments',
    emptyDescription: 'Sets of values such as Development or Production will appear here.'
  },
  {
    id: 'variables',
    label: 'Variables',
    icon: Braces,
    emptyTitle: 'No variables',
    emptyDescription: 'Variables you can reference as {{NAME}} will appear here.'
  }
]
