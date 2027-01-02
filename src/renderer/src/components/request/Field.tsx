import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type ComponentProps } from 'react'
import { IconButton } from '@/components/IconButton'
import { Input } from '@/components/ui/input'

type FieldProps = ComponentProps<typeof Input> & { label: string; secret?: boolean }

/** Labelled input. Secrets are masked until the user asks to see them. */
export function Field({ label, secret, ...props }: FieldProps) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-28 shrink-0 text-muted-foreground">
        {label}
      </label>
      <Input
        id={id}
        type={secret && !shown ? 'password' : 'text'}
        spellCheck={false}
        autoComplete="off"
        className="h-8 font-mono text-xs"
        {...props}
      />
      {secret && (
        <IconButton
          label={shown ? `Hide ${label}` : `Show ${label}`}
          className="size-7"
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </IconButton>
      )}
    </div>
  )
}
