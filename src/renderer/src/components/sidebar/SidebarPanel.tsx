import { CollectionsPanel } from '@/components/sidebar/CollectionsPanel'
import { EnvironmentsPanel } from '@/components/sidebar/EnvironmentsPanel'
import { HistoryPanel } from '@/components/sidebar/HistoryPanel'
import { VariablesPanel } from '@/components/sidebar/VariablesPanel'
import { SECTIONS } from '@/lib/sections'
import { useUiStore } from '@/stores/ui.store'

export function SidebarPanel() {
  const activeSection = useUiStore((state) => state.activeSection)
  const section = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0]!

  return (
    <aside aria-labelledby="sidebar-title" className="flex h-full flex-col bg-card">
      <h2
        id="sidebar-title"
        className="shrink-0 border-b px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
      >
        {section.label}
      </h2>
      <div className="min-h-0 flex-1 overflow-auto">
        {section.id === 'collections' && <CollectionsPanel />}
        {section.id === 'environments' && <EnvironmentsPanel />}
        {section.id === 'variables' && <VariablesPanel />}
        {section.id === 'history' && <HistoryPanel />}
      </div>
    </aside>
  )
}
