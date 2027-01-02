import { Braces, FolderTree, History, Layers, type LucideIcon } from 'lucide-react'

export type SectionId = 'collections' | 'history' | 'environments' | 'variables'

export interface Section {
  id: SectionId
  label: string
  icon: LucideIcon
}

export const SECTIONS: readonly Section[] = [
  {
    id: 'collections',
    label: 'Collections',
    icon: FolderTree
  },
  {
    id: 'history',
    label: 'History',
    icon: History
  },
  {
    id: 'environments',
    label: 'Environments',
    icon: Layers
  },
  {
    id: 'variables',
    label: 'Variables',
    icon: Braces
  }
]
