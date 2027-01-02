import { looksLikeCurl, toCurl, type Shell } from '@shared/curl'
import { mapDraftText, redact } from '@shared/draft'
import { found, interpolate } from '@shared/variables'
import { Copy, FileJson } from 'lucide-react'
import { useState } from 'react'
import { exportCollection, importCurl, importPostman } from '@/actions/transfer.actions'
import { OptionSelect } from '@/components/request/OptionSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useVariables } from '@/stores/environment.store'
import { useModalStore } from '@/stores/modal.store'
import { useRequestStore } from '@/stores/request.store'

const AREA =
  'w-full resize-none rounded-md border bg-background p-2 font-mono text-xs outline-none select-text focus-visible:ring-1 focus-visible:ring-ring'

const close = (): void => useModalStore.getState().close()

function Header({ title, description }: { title: string; description: string }) {
  return (
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  )
}

function CloseButton({ label = 'Cancel' }: { label?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={close}>
      {label}
    </Button>
  )
}

export function ImportDialog() {
  const [command, setCommand] = useState('')
  const [scripts, setScripts] = useState(false)
  return (
    <div className="min-w-0 space-y-3">
      <Header title="Import" description="A Postman collection file, or a cURL command." />
      <Button
        variant="outline"
        size="sm"
        className="w-full text-xs"
        onClick={() => {
          close()
          void importPostman(scripts)
        }}
      >
        <FileJson /> Choose Postman collection (v2.0 or v2.1)
      </Button>
      <label className="flex items-start gap-2 text-xs">
        <Checkbox checked={scripts} onCheckedChange={(v) => setScripts(v === true)} />
        <span>
          Include its scripts. Only for files you trust: scripts can read your variables and send
          them anywhere.
        </span>
      </label>
      <textarea
        value={command}
        aria-label="cURL command"
        placeholder="curl https://api.example.com/users -H 'Accept: application/json'"
        spellCheck={false}
        rows={7}
        className={AREA}
        onChange={(e) => {
          useModalStore.getState().lock()
          setCommand(e.target.value)
        }}
      />
      <DialogFooter>
        <CloseButton />
        <Button
          size="sm"
          disabled={!looksLikeCurl(command)}
          onClick={() => {
            close()
            importCurl(command)
          }}
        >
          Import cURL
        </Button>
      </DialogFooter>
    </div>
  )
}

function SecretsOption({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      Include passwords, tokens and keys
    </label>
  )
}

export function ExportDialog({ collectionId, name }: { collectionId: string; name: string }) {
  const [secrets, setSecrets] = useState(false)
  return (
    <div className="space-y-3">
      <Header
        title={`Export "${name}"`}
        description="Saves a Postman v2.1 collection. Environment variables and chosen files are not included."
      />
      <SecretsOption checked={secrets} onChange={setSecrets} />
      <p className="text-xs text-muted-foreground">
        {secrets
          ? 'The file will contain credentials as readable text.'
          : 'Authorization fields and credential headers are left blank. Anything typed into a URL, body or script is still exported.'}
      </p>
      <DialogFooter>
        <CloseButton />
        <Button
          size="sm"
          onClick={() => {
            close()
            void exportCollection(collectionId, secrets)
          }}
        >
          Export
        </Button>
      </DialogFooter>
    </div>
  )
}

export function CurlDialog() {
  const draft = useRequestStore((s) => s.draft)
  const variables = useVariables()
  const [shell, setShell] = useState<Shell>('cmd')
  const [secrets, setSecrets] = useState(false)
  const [copied, setCopied] = useState(false)

  // Without secrets, a secret variable stays as {{NAME}}.
  const source = secrets ? draft : redact(draft, '<redacted>')
  const resolved = mapDraftText(source, (text) =>
    interpolate(text, (name) => {
      const variable = variables.get(name)
      return secrets || !variable?.secret ? found(variable) : undefined
    })
  )
  const command = toCurl(resolved, shell)

  const change = <T,>(set: (value: T) => void) => (value: T) => {
    setCopied(false)
    set(value)
  }

  return (
    <div className="min-w-0 space-y-3">
      <Header title="Copy as cURL" description="Scripts are not run, so their changes are not included." />
      <div className="flex items-center justify-between gap-3">
        <OptionSelect
          label="Command format"
          value={shell}
          onChange={change(setShell)}
          options={[
            ['cmd', 'Command Prompt'],
            ['bash', 'Bash']
          ]}
        />
        <SecretsOption checked={secrets} onChange={change(setSecrets)} />
      </div>
      <textarea readOnly value={command} aria-label="Generated command" rows={10} className={AREA} />
      <DialogFooter>
        <CloseButton label="Close" />
        <Button
          size="sm"
          onClick={async () => {
            await window.apiPilot.clipboard.writeText(command)
            setCopied(true)
          }}
        >
          <Copy /> {copied ? 'Copied' : 'Copy'}
        </Button>
      </DialogFooter>
    </div>
  )
}

export function NoticeDialog({ title, messages }: { title: string; messages: string[] }) {
  return (
    <div className="min-w-0 space-y-3">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="sr-only">Import results</DialogDescription>
      </DialogHeader>
      <ul className="max-h-[40vh] space-y-1 overflow-auto text-sm select-text">
        {messages.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <DialogFooter>
        <Button size="sm" onClick={close}>
          OK
        </Button>
      </DialogFooter>
    </div>
  )
}
