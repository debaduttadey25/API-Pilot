import { Pencil } from 'lucide-react'
import { editVariables } from '@/actions/environment.actions'
import { Button } from '@/components/ui/button'
import { useActiveEnvironment, useEnvironmentStore, useVariables } from '@/stores/environment.store'

/** What {{name}} resolves to right now, and where each value comes from. */
export function VariablesPanel() {
  const globalsId = useEnvironmentStore((s) => s.data?.globals.id)
  const active = useActiveEnvironment()
  const variables = useVariables()
  if (!globalsId) return null

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 space-y-1.5 p-2">
        <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => editVariables(globalsId)}>
          <Pencil /> Edit global variables
        </Button>
        {active && (
          <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => editVariables(active.id)}>
            <Pencil /> <span className="truncate">Edit {active.name}</span>
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
        {variables.size === 0 ? (
          <p className="p-2 text-center text-xs text-muted-foreground">
            No variables are in effect. Add some, then use them as {'{{NAME}}'}.
          </p>
        ) : (
          <ul aria-label="Variables in effect" className="space-y-2 select-text">
            {[...variables].map(([name, variable]) => (
              <li key={name} className="rounded-md border px-2 py-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-semibold">{name}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {variable.source === 'global' ? 'Global' : 'Environment'}
                  </span>
                </div>
                <div className="truncate font-mono text-xs text-muted-foreground">
                  {variable.secret ? '••••••••' : variable.value || '(empty)'}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
