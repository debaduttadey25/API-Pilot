import { ChevronDown } from 'lucide-react'
import { deleteNode, newWorkspace, renameNode, switchWorkspace } from '@/actions/library.actions'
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
import { useLibraryStore } from '@/stores/library.store'

export function WorkspaceSelector() {
  const library = useLibraryStore((s) => s.library)
  if (!library) return null
  const current = library.workspaces.find((w) => w.id === library.workspaceId)!

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Workspace" className="app-no-drag ml-2 max-w-52 text-xs">
          <span className="truncate">{current.name}</span>
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuRadioGroup value={current.id} onValueChange={switchWorkspace}>
          {library.workspaces.map((w) => (
            <DropdownMenuRadioItem key={w.id} value={w.id} className="text-xs">
              {w.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-xs" onSelect={newWorkspace}>
          New workspace
        </DropdownMenuItem>
        <DropdownMenuItem className="text-xs" onSelect={() => renameNode('workspace', current.id, current.name)}>
          Rename workspace
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-xs"
          variant="destructive"
          disabled={library.workspaces.length === 1}
          onSelect={() => deleteNode('workspace', current.id, current.name)}
        >
          Delete workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
