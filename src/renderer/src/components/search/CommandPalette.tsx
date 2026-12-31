import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut
} from '@/components/ui/command'
import { openRequest } from '@/actions/library.actions'
import { COMMANDS, type Command } from '@/lib/commands'
import { formatShortcut } from '@/lib/shortcuts'
import { METHOD_COLOR } from '@/lib/method'
import { cn } from '@/lib/utils'
import { useLibraryStore } from '@/stores/library.store'
import { useUiStore } from '@/stores/ui.store'

export function CommandPalette() {
  const open = useUiStore((state) => state.dialog === 'search')
  const setDialog = useUiStore((state) => state.setDialog)
  const requests = useLibraryStore((state) => state.library?.requests)

  const select = (command: Command): void => {
    setDialog(null)
    command.run()
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => setDialog(next ? 'search' : null)}
      title="Search"
      description="Find a saved request or a command"
      showCloseButton={false}
    >
      <CommandInput placeholder="Search requests and commands…" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        {!!requests?.length && (
          <CommandGroup heading="Saved requests">
            {requests.map((request) => (
              <CommandItem
                key={request.id}
                value={`${request.name} ${request.url} ${request.id}`}
                onSelect={() => {
                  setDialog(null)
                  openRequest(request.id)
                }}
              >
                <span className={cn('w-12 font-mono text-[10px] font-semibold', METHOD_COLOR[request.method])}>
                  {request.method}
                </span>
                <span>{request.name}</span>
                <span className="truncate font-mono text-xs text-muted-foreground">{request.url}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Commands">
          {COMMANDS.filter((c) => !c.hidden).map((command) => (
            <CommandItem key={command.id} onSelect={() => select(command)}>
              <command.icon aria-hidden />
              {command.label}
              {command.shortcut && (
                <CommandShortcut>{formatShortcut(command.shortcut)}</CommandShortcut>
              )}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
