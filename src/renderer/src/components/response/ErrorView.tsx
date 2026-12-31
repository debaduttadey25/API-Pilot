import type { RequestError } from '@shared/response'
import { CircleAlert } from 'lucide-react'

export function ErrorView({ error }: { error: RequestError }) {
  return (
    <div role="alert" className="flex gap-3 p-4">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <div className="space-y-1 select-text">
        <p className="font-medium">{error.message}</p>
        {error.detail && <p className="font-mono text-xs text-muted-foreground">{error.detail}</p>}
      </div>
    </div>
  )
}
