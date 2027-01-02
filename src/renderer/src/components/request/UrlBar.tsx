import { looksLikeCurl } from '@shared/curl'
import { HTTP_METHODS, type HttpMethod } from '@shared/request'
import { Code, Save, SendHorizontal, X } from 'lucide-react'
import { saveRequest } from '@/actions/library.actions'
import { importCurl, openCurl } from '@/actions/transfer.actions'
import { IconButton } from '@/components/IconButton'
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
import { METHOD_COLOR } from '@/lib/method'
import { cn } from '@/lib/utils'
import { useRequestStore } from '@/stores/request.store'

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
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text')
          if (!looksLikeCurl(pasted)) return
          e.preventDefault()
          importCurl(pasted)
        }}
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
      <IconButton type="button" variant="outline" label="Save request" onClick={() => void saveRequest()}>
        <Save />
      </IconButton>
      <IconButton type="button" variant="outline" label="Copy as cURL" onClick={openCurl}>
        <Code />
      </IconButton>
    </form>
  )
}
