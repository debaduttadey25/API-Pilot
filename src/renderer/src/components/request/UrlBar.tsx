import { HTTP_METHODS, type HttpMethod } from '@shared/request'
import { SendHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { URL_INPUT_ID } from '@/lib/layout'
import { cn } from '@/lib/utils'
import { useRequestStore } from '@/stores/request.store'

const METHOD_COLOR: Record<HttpMethod, string> = {
  GET: 'text-success',
  POST: 'text-warning',
  PUT: 'text-primary',
  PATCH: 'text-primary',
  DELETE: 'text-destructive'
}

export function UrlBar() {
  const method = useRequestStore((s) => s.draft.method)
  const url = useRequestStore((s) => s.draft.url)
  const sending = useRequestStore((s) => s.requestId !== null)
  const { update, setUrl, send, cancel } = useRequestStore.getState()

  return (
    <form
      className="flex shrink-0 gap-2 p-3 pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        void send()
      }}
    >
      <Select value={method} onValueChange={(v) => update({ method: v as HttpMethod })}>
        <SelectTrigger aria-label="HTTP method" className={cn('w-28 font-mono text-xs font-semibold', METHOD_COLOR[method])}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {HTTP_METHODS.map((m) => (
            <SelectItem key={m} value={m} className={cn('font-mono text-xs font-semibold', METHOD_COLOR[m])}>
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        id={URL_INPUT_ID}
        value={url}
        aria-label="Request URL"
        placeholder="https://api.example.com/users"
        spellCheck={false}
        className="font-mono text-xs"
        onChange={(e) => setUrl(e.target.value)}
      />
      {sending ? (
        <Button type="button" variant="outline" className="w-24" onClick={() => void cancel()}>
          <X /> Cancel
        </Button>
      ) : (
        <Button type="submit" className="w-24">
          <SendHorizontal /> Send
        </Button>
      )}
    </form>
  )
}
