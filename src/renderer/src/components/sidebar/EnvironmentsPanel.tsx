import { Check, Layers, Plus } from 'lucide-react'
import { editVariables, newEnvironment, selectEnvironment } from '@/actions/environment.actions'
import { deleteNode, renameNode } from '@/actions/library.actions'
import { ActionMenu } from '@/components/ActionMenu'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useActiveEnvironment, useEnvironmentStore } from '@/stores/environment.store'

export function EnvironmentsPanel() {
  const environments = useEnvironmentStore((s) => s.data?.environments)
  const active = useActiveEnvironment()
  if (!environments) return null

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 p-2">
        <Button variant="outline" size="sm" className="w-full text-xs" onClick={newEnvironment}>
          <Plus /> New environment
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-1 pb-2">
        {environments.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No environments"
            description="Create Development, Staging or Production, each with its own values."
          />
        ) : (
          <ul aria-label="Environments">
            {environments.map((environment) => {
              const selected = environment.id === active?.id
              return (
                <li
                  key={environment.id}
                  aria-label={environment.name}
                  className={cn('group flex items-center gap-1 rounded-md pr-1 hover:bg-accent', selected && 'bg-accent')}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 py-1 pl-2 text-left"
                    onClick={() => editVariables(environment.id)}
                  >
                    <Check className={cn('size-3.5 shrink-0 text-success', !selected && 'invisible')} aria-label={selected ? 'Active' : undefined} />
                    <span className="truncate">{environment.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{environment.variables.length}</span>
                  </button>
                  <ActionMenu
                    label={`Actions for ${environment.name}`}
                    actions={[
                      { label: 'Set as active', run: () => selectEnvironment(environment.id) },
                      { label: 'Edit variables', run: () => editVariables(environment.id) },
                      { label: 'Rename', run: () => renameNode('environment', environment.id, environment.name) },
                      { label: 'Delete', run: () => deleteNode('environment', environment.id, environment.name), destructive: true }
                    ]}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
