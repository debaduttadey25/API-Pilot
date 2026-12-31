import type { KeyValue } from '@shared/request'
import { Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from '@/components/IconButton'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { newRow } from '@/lib/request'
import { cn } from '@/lib/utils'

interface KeyValueEditorProps<T extends KeyValue> {
  /** Singular noun used in labels, such as "header". */
  noun: string
  rows: T[]
  onChange: (rows: T[]) => void
  createRow?: () => T
  /** Replaces the plain value input, for example with a file picker. */
  renderValue?: (row: T, patch: (change: Partial<T>) => void, label: string) => ReactNode
}

export function KeyValueEditor<T extends KeyValue>({
  noun,
  rows,
  onChange,
  createRow = newRow as () => T,
  renderValue
}: KeyValueEditorProps<T>) {
  return (
    <div className="space-y-1">
      {rows.map((row, index) => {
        const patch = (change: Partial<T>): void =>
          onChange(rows.map((r) => (r.id === row.id ? { ...r, ...change } : r)))
        const label = `${noun} ${index + 1}`
        return (
          <div key={row.id} className="flex items-center gap-2">
            <Checkbox
              checked={row.enabled}
              aria-label={`Enable ${label}`}
              onCheckedChange={(checked) => patch({ enabled: checked === true } as Partial<T>)}
            />
            <Input
              value={row.key}
              placeholder="Key"
              aria-label={`${label} key`}
              spellCheck={false}
              className={cn('h-7 flex-1 font-mono text-xs', !row.enabled && 'opacity-50')}
              onChange={(e) => patch({ key: e.target.value } as Partial<T>)}
            />
            <div className={cn('flex flex-[2] items-center gap-2', !row.enabled && 'opacity-50')}>
              {renderValue ? (
                renderValue(row, patch, label)
              ) : (
                <Input
                  value={row.value}
                  placeholder="Value"
                  aria-label={`${label} value`}
                  spellCheck={false}
                  className="h-7 font-mono text-xs"
                  onChange={(e) => patch({ value: e.target.value } as Partial<T>)}
                />
              )}
            </div>
            <IconButton
              label={`Remove ${label}`}
              className="size-7 text-muted-foreground"
              onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
            >
              <Trash2 />
            </IconButton>
          </div>
        )
      })}
      <Button
        variant="ghost"
        size="sm"
        className="text-xs text-muted-foreground"
        onClick={() => onChange([...rows, createRow()])}
      >
        <Plus /> Add {noun}
      </Button>
    </div>
  )
}
