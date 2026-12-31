import { ArrowDownToLine, LoaderCircle } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { useRequestStore } from '@/stores/request.store'
import { ErrorView } from './ErrorView'
import { ResponseView } from './ResponseView'

export function ResponsePanel() {
  const sending = useRequestStore((s) => s.requestId !== null)
  const result = useRequestStore((s) => s.result)
  const failure = useRequestStore((s) => s.failure)

  if (sending) {
    return (
      <div role="status" className="flex h-full items-center justify-center gap-2 text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden /> Sending…
      </div>
    )
  }
  if (failure) return <ErrorView error={{ code: 'UNKNOWN', message: failure }} />
  if (!result) {
    return (
      <EmptyState
        icon={ArrowDownToLine}
        title="No response"
        description="Press Send or Ctrl+Enter to run the request."
      />
    )
  }
  return <ResponseView result={result} />
}
