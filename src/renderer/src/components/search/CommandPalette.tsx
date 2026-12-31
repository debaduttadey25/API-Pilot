import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut
} from '@/components/ui/command'
import { COMMANDS, type Command } from '@/lib/commands'
import { formatShortcut } from '@/lib/shortcuts'
import { useUiStore } from '@/stores/ui.store'

export function CommandPalette() {
  const open = useUiStore((state) => state.dialog === 'search')
  const setDialog = useUiStore((state) => state.setDialog)

  const select = (command: Command): void => {
    setDialog(null)
    command.run()
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => setDialog(next ? 'search' : null)}
      title="Search"
      description="Find a command"
      showCloseButton={false}
    >
      <CommandInput placeholder="Search commands…" />
      <CommandList>
        <CommandEmpty>No matching command.</CommandEmpty>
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
