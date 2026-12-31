import { ChevronDown, Layers } from 'lucide-react'
import { selectEnvironment } from '@/actions/environment.actions'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useActiveEnvironment, useEnvironmentStore } from '@/stores/environment.store'
import { useUiStore } from '@/stores/ui.store'

const NONE = 'none'

export function EnvironmentSelector() {
  const environments = useEnvironmentStore((s) => s.data?.environments)
  const active = useActiveEnvironment()
  if (!environments) return null

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Environment" className="app-no-drag mr-1 max-w-52 text-xs">
          <Layers />
          <span className="truncate">{active?.name ?? 'No environment'}</span>
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuRadioGroup
          value={active?.id ?? NONE}
          onValueChange={(id) => selectEnvironment(id === NONE ? null : id)}
        >
          <DropdownMenuRadioItem value={NONE} className="text-xs">
            No environment
          </DropdownMenuRadioItem>
          {environments.map((e) => (
            <DropdownMenuRadioItem key={e.id} value={e.id} className="text-xs">
              {e.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-xs" onSelect={() => useUiStore.getState().showSection('environments')}>
          Manage environments
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
