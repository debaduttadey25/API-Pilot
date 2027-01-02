import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { destinations, moveRequest, saveRequestAs } from '@/actions/library.actions'
import {
  CurlDialog,
  ExportDialog,
  ImportDialog,
  NoticeDialog
} from '@/components/dialogs/TransferDialogs'
import { VariablesEditor } from '@/components/dialogs/VariablesEditor'
import { OptionSelect } from '@/components/request/OptionSelect'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore, type Modal } from '@/stores/modal.store'
import { useRequestStore } from '@/stores/request.store'

interface FrameProps {
  title: string
  description?: string
  submitLabel: string
  destructive?: boolean
  canSubmit?: boolean
  onSubmit: () => void
  children?: ReactNode
}

function Frame(props: FrameProps) {
  const close = useModalStore((s) => s.close)
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (props.canSubmit === false) return
    close()
    props.onSubmit()
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{props.title}</DialogTitle>
        <DialogDescription className={props.description ? undefined : 'sr-only'}>
          {props.description ?? props.title}
        </DialogDescription>
      </DialogHeader>
      {props.children}
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={close}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          variant={props.destructive ? 'destructive' : 'default'}
          disabled={props.canSubmit === false}
        >
          {props.submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

function TextField(props: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {props.label}
      </label>
      <Input
        id={id}
        autoFocus
        maxLength={120}
        value={props.value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  )
}

function NameForm({ modal }: { modal: Extract<Modal, { type: 'name' }> }) {
  const [name, setName] = useState(modal.initial)
  return (
    <Frame
      title={modal.title}
      submitLabel="OK"
      canSubmit={name.trim() !== ''}
      onSubmit={() => modal.onSubmit(name.trim())}
    >
      <TextField label="Name" value={name} onChange={setName} />
    </Frame>
  )
}

/** Stands for a collection that does not exist yet; real keys contain a slash. */
const NEW = 'new'

/** Picks where a request lives: for the first save, or when moving it. */
function LocationForm({ requestId }: { requestId?: string }) {
  const library = useLibraryStore((s) => s.library)!
  const options = destinations(library)
  const current = library.requests.find((r) => r.id === requestId)
  const url = useRequestStore((s) => s.draft.url)

  const key = (l: { collectionId: string; folderId: string | null }): string =>
    `${l.collectionId}/${l.folderId ?? ''}`
  const [chosen, setChosen] = useState(current ? key(current) : options[0] ? key(options[0]) : '')
  const [name, setName] = useState(url.split('?')[0]!.split('/').filter(Boolean).pop() ?? '')
  const [newCollection, setNewCollection] = useState('My Collection')

  const location = options.find((o) => key(o) === chosen)
  const saving = requestId === undefined
  const choices = options.map((o) => [key(o), o.label] as const)

  return (
    <Frame
      title={saving ? 'Save request' : 'Move request'}
      submitLabel={saving ? 'Save' : 'Move'}
      canSubmit={(!saving || name.trim() !== '') && (!!location || newCollection.trim() !== '')}
      onSubmit={() => {
        if (!saving) return void (location && moveRequest(requestId, location))
        void saveRequestAs(name.trim(), location ?? { newCollection: newCollection.trim() })
      }}
    >
      {saving && <TextField label="Request name" value={name} onChange={setName} />}
      {options.length > 0 ? (
        <OptionSelect
          label="Destination"
          value={chosen}
          onChange={setChosen}
          options={saving ? [...choices, [NEW, 'New collection…'] as const] : choices}
        />
      ) : null}
      {!location && (
        <TextField label="New collection name" value={newCollection} onChange={setNewCollection} />
      )}
    </Frame>
  )
}

function Content({ modal }: { modal: Modal }) {
  switch (modal.type) {
    case 'name':
      return <NameForm modal={modal} />
    case 'confirm':
      return (
        <Frame
          title={modal.title}
          description={modal.message}
          submitLabel={modal.confirmLabel}
          destructive
          onSubmit={modal.onConfirm}
        />
      )
    case 'save':
      return <LocationForm />
    case 'move':
      return <LocationForm requestId={modal.requestId} />
    case 'import':
      return <ImportDialog />
    case 'export':
      return <ExportDialog collectionId={modal.collectionId} name={modal.name} />
    case 'curl':
      return <CurlDialog />
    case 'notice':
      return <NoticeDialog title={modal.title} messages={modal.messages} />
    case 'variables':
      return <VariablesEditor environmentId={modal.environmentId} />
    case 'error':
      return (
        <Frame
          title="That did not work"
          description={modal.message}
          submitLabel="OK"
          onSubmit={() => {}}
        />
      )
  }
}

export function Modals() {
  const modal = useModalStore((s) => s.modal)
  const close = useModalStore((s) => s.close)
  const instance = useModalStore((s) => s.instance)
  return (
    <Dialog key={instance} open={modal !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className={
          modal?.type === 'variables' || modal?.type === 'curl' ? 'sm:max-w-3xl' : 'sm:max-w-md'
        }
        showCloseButton={false}
        onEscapeKeyDown={(e) => useModalStore.getState().locked && e.preventDefault()}
        onInteractOutside={(e) => useModalStore.getState().locked && e.preventDefault()}
      >
        {modal && <Content modal={modal} />}
      </DialogContent>
    </Dialog>
  )
}
