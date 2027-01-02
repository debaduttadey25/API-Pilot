import { found, interpolate } from '@shared/variables'
import { useVariables } from '@/stores/environment.store'
import { useRequestStore } from '@/stores/request.store'

/** Previews the URL with variables filled in. Secrets stay masked. */
export function ResolvedUrl() {
  const url = useRequestStore((s) => s.draft.url)
  const variables = useVariables()
  if (!url.includes('{{')) return null

  const missing = new Set<string>()
  const resolved = interpolate(
    url,
    (name) => {
      const variable = variables.get(name)
      return found(variable, variable?.secret ? '••••••' : variable?.value)
    },
    (name) => missing.add(name)
  )

  return (
    <p data-testid="resolved-url" className="shrink-0 truncate px-3 pb-1 font-mono text-xs text-muted-foreground">
      {missing.size > 0 ? (
        <span className="text-warning">Undefined: {[...missing].join(', ')}</span>
      ) : (
        resolved
      )}
    </p>
  )
}
