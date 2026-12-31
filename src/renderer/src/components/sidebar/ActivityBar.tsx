import { IconButton } from '@/components/IconButton'
import { SECTIONS } from '@/lib/sections'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/ui.store'

export function ActivityBar() {
  const { activeSection, sidebarVisible, selectSection } = useUiStore()

  return (
    <nav aria-label="Sections" className="flex w-12 shrink-0 flex-col items-center gap-1 border-r bg-card py-2">
      {SECTIONS.map(({ id, label, icon: Icon }) => {
        const active = sidebarVisible && activeSection === id
        return (
          <IconButton
            key={id}
            label={label}
            side="right"
            aria-pressed={active}
            className={cn(
              'relative text-muted-foreground',
              active &&
                'text-foreground before:absolute before:top-1.5 before:bottom-1.5 before:-left-1.5 before:w-0.5 before:rounded-full before:bg-primary'
            )}
            onClick={() => selectSection(id)}
          >
            <Icon className="size-[18px]" />
          </IconButton>
        )
      })}
    </nav>
  )
}
