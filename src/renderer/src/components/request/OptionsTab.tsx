import type { RequestDraft } from '@shared/request'
import { Checkbox } from '@/components/ui/checkbox'
import { useRequestStore } from '@/stores/request.store'
import { Field } from './Field'

export function OptionsTab() {
  const options = useRequestStore((s) => s.draft.options)
  const update = useRequestStore((s) => s.update)
  const patch = (change: Partial<RequestDraft['options']>): void =>
    update({ options: { ...options, ...change } })

  return (
    <div className="max-w-md space-y-3">
      <Field
        label="Timeout (ms)"
        inputMode="numeric"
        value={String(options.timeoutMs)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '')
          patch({ timeoutMs: Math.min(Number(digits), 600_000) })
        }}
      />
      <p className="text-xs text-muted-foreground">0 waits indefinitely. Maximum 600000.</p>
      <label className="flex items-center gap-2">
        <Checkbox checked={options.followRedirects} onCheckedChange={(v) => patch({ followRedirects: v === true })} />
        Follow redirects
      </label>
      <label className="flex items-center gap-2">
        <Checkbox checked={options.verifyTls} onCheckedChange={(v) => patch({ verifyTls: v === true })} />
        Verify SSL certificate
      </label>
      {!options.verifyTls && (
        <p className="text-xs text-warning">
          The server's identity is not checked. Use this only for development servers you control.
        </p>
      )}
    </div>
  )
}
