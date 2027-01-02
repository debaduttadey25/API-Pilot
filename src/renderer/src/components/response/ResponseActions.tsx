import { Check, Copy, Download, Search } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '@/components/IconButton'
import { openResponseSearch } from '@/lib/editor'
import { requestService } from '@/services/request.service'
import { useRequestStore } from '@/stores/request.store'

interface ResponseActionsProps {
  /** What Copy puts on the clipboard; null when the body is not text. */
  text: string | null
  searchable: boolean
}

export function ResponseActions({ text, searchable }: ResponseActionsProps) {
  const [notice, setNotice] = useState<'copied' | 'saved' | 'failed' | null>(null)

  const flash = (next: 'copied' | 'saved' | 'failed'): void => {
    setNotice(next)
    setTimeout(() => setNotice(null), 2000)
  }
  const copy = async (): Promise<void> => {
    const reply = await requestService.copyText(text ?? '')
    flash(reply.ok ? 'copied' : 'failed')
  }
  const download = async (): Promise<void> => {
    const id = useRequestStore.getState().resultId
    if (!id) return
    const reply = await requestService.saveResponse(id)
    if (!reply.ok) flash('failed')
    else if (reply.data) flash('saved')
  }

  return (
    <div className="ml-auto flex items-center gap-1">
      <span role="status" className="text-muted-foreground">
        {notice === 'copied' && 'Copied'}
        {notice === 'saved' && 'Saved'}
        {notice === 'failed' && <span className="text-destructive">That did not work</span>}
      </span>
      {searchable && (
        <IconButton label="Search response" className="size-7" onClick={() => openResponseSearch()}>
          <Search />
        </IconButton>
      )}
      <IconButton label="Copy response" className="size-7" disabled={!text} onClick={() => void copy()}>
        {notice === 'copied' ? <Check /> : <Copy />}
      </IconButton>
      <IconButton label="Download response" className="size-7" onClick={() => void download()}>
        <Download />
      </IconButton>
    </div>
  )
}
