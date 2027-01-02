import type { Environment, Variable } from '@shared/variables'
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { saveVariables } from '@/actions/environment.actions'
import { IconButton } from '@/components/IconButton'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useEnvironmentStore } from '@/stores/environment.store'
import { useModalStore } from '@/stores/modal.store'

const newVariable = (): Variable => ({
  id: crypto.randomUUID(),
  name: '',
  value: '',
  secret: false,
  enabled: true
})

function Row({ variable, index, onChange, onRemove }: {
  variable: Variable
  index: number
  onChange: (change: Partial<Variable>) => void
  onRemove: () => void
}) {
  const [shown, setShown] = useState(false)
  const label = `variable ${index + 1}`
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        checked={variable.enabled}
        aria-label={`Enable ${label}`}
        onCheckedChange={(v) => onChange({ enabled: v === true })}
      />
      <Input
        value={variable.name}
        placeholder="NAME"
        aria-label={`${label} name`}
        spellCheck={false}
        maxLength={120}
        className="h-7 flex-1 font-mono text-xs"
        // Braces belong to the {{reference}}, not to the name.
        onChange={(e) => onChange({ name: e.target.value.replace(/[{}]/g, '') })}
      />
      <Input
        value={variable.value}
        type={variable.secret && !shown ? 'password' : 'text'}
        placeholder="Value"
        aria-label={`${label} value`}
        spellCheck={false}
        autoComplete="off"
        className="h-7 flex-[2] font-mono text-xs"
        // Typed by a person, so references in it work again.
        onChange={(e) => onChange({ value: e.target.value, literal: false })}
      />
      <IconButton
        type="button"
        label={shown ? `Hide ${label}` : `Show ${label}`}
        className="size-7"
        disabled={!variable.secret}
        onClick={() => setShown(!shown)}
      >
        {shown ? <EyeOff /> : <Eye />}
      </IconButton>
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Checkbox
          checked={variable.secret}
          aria-label={`${label} is secret`}
          onCheckedChange={(v) => {
            setShown(false)
            onChange({ secret: v === true })
          }}
        />
        Secret
      </label>
      <IconButton type="button" label={`Remove ${label}`} className="size-7 text-muted-foreground" onClick={onRemove}>
        <Trash2 />
      </IconButton>
    </div>
  )
}

function Form({ environment, isGlobal }: { environment: Environment; isGlobal: boolean }) {
  const [variables, setVariables] = useState(
    environment.variables.length ? environment.variables : [newVariable()]
  )
  const { close, lock } = useModalStore.getState()

  // Once edited, only Cancel or Save close the dialog.
  const change = (next: Variable[]): void => {
    lock()
    setVariables(next)
  }

  const enabled = variables.filter((v) => v.enabled && v.name.trim()).map((v) => v.name.trim())
  const duplicate = enabled.find((name, i) => enabled.indexOf(name) !== i)

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    close()
    void saveVariables(environment.id, variables)
  }

  return (
    <form onSubmit={submit} className="min-w-0 space-y-3">
      <DialogHeader>
        <DialogTitle>{isGlobal ? 'Global variables' : environment.name}</DialogTitle>
        <DialogDescription>
          {isGlobal
            ? 'Available in every environment of this workspace.'
            : 'Use these as {{NAME}}. They override global variables of the same name.'}
        </DialogDescription>
      </DialogHeader>
      <div className="max-h-[50vh] space-y-1.5 overflow-auto p-0.5">
        {variables.map((variable, index) => (
          <Row
            key={variable.id}
            variable={variable}
            index={index}
            onChange={(patch) =>
              change(variables.map((v) => (v.id === variable.id ? { ...v, ...patch } : v)))
            }
            onRemove={() => change(variables.filter((v) => v.id !== variable.id))}
          />
        ))}
      </div>
      <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => change([...variables, newVariable()])}>
        <Plus /> Add variable
      </Button>
      {duplicate && (
        <p className="text-xs text-warning">
          "{duplicate}" is defined more than once. The last one wins.
        </p>
      )}
      <p className="text-xs text-muted-foreground">Secret values are encrypted on disk.</p>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" size="sm">
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}

export function VariablesEditor({ environmentId }: { environmentId: string }) {
  const data = useEnvironmentStore((s) => s.data)
  const isGlobal = data?.globals.id === environmentId
  const environment = isGlobal ? data.globals : data?.environments.find((e) => e.id === environmentId)
  if (!environment) return null
  return <Form environment={environment} isGlobal={isGlobal} />
}
