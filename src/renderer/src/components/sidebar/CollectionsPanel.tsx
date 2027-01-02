import type { Folder, Library, RequestSummary } from '@shared/library'
import { ChevronRight, Folder as FolderIcon, FolderTree, Plus, Upload } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  deleteNode,
  newCollection,
  newFolder,
  newRequestIn,
  openRequest,
  renameNode,
  type Location
} from '@/actions/library.actions'
import { openExport, openImport } from '@/actions/transfer.actions'
import { ActionMenu } from '@/components/ActionMenu'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { METHOD_COLOR } from '@/lib/method'
import { cn } from '@/lib/utils'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore } from '@/stores/modal.store'
import { useRequestStore } from '@/stores/request.store'
import { useUiStore } from '@/stores/ui.store'

const ROW = 'group flex items-center gap-1 rounded-md pr-1 hover:bg-accent'
const indent = (depth: number): { paddingLeft: number } => ({ paddingLeft: 6 + depth * 12 })

interface BranchProps {
  id: string
  name: string
  kind: 'collection' | 'folder'
  location: Location
  depth: number
  children: ReactNode
}

/** A collection or folder: a toggle row with its contents underneath. */
function Branch({ id, name, kind, location, depth, children }: BranchProps) {
  const open = useUiStore((s) => s.expanded.includes(id))
  const toggle = useUiStore((s) => s.toggleExpanded)
  return (
    <li role="treeitem" aria-expanded={open} aria-label={name}>
      <div className={ROW}>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
          style={indent(depth)}
          onClick={() => toggle(id)}
        >
          <ChevronRight className={cn('size-3.5 shrink-0', open && 'rotate-90')} aria-hidden />
          {kind === 'folder' && <FolderIcon className="size-3.5 shrink-0" aria-hidden />}
          <span className={cn('truncate', kind === 'collection' && 'font-medium')}>{name}</span>
        </button>
        <ActionMenu
          label={`Actions for ${name}`}
          actions={[
            { label: 'New request', run: () => newRequestIn(location) },
            { label: 'New folder', run: () => newFolder(location) },
            { label: 'Rename', run: () => renameNode(kind, id, name) },
            ...(kind === 'collection' ? [{ label: 'Export', run: () => openExport(id, name) }] : []),
            { label: 'Delete', run: () => deleteNode(kind, id, name), destructive: true }
          ]}
        />
      </div>
      {open && <ul role="group">{children}</ul>}
    </li>
  )
}

function RequestRow({ request, depth }: { request: RequestSummary; depth: number }) {
  const active = useRequestStore((s) => s.saved?.id === request.id)
  const move = (): void => useModalStore.getState().open({ type: 'move', requestId: request.id })
  return (
    <li role="treeitem" aria-selected={active} aria-label={request.name}>
      <div className={cn(ROW, active && 'bg-accent')}>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left"
          style={indent(depth)}
          onClick={() => openRequest(request.id)}
        >
          <span className={cn('w-10 shrink-0 font-mono text-[10px] font-semibold', METHOD_COLOR[request.method])}>
            {request.method}
          </span>
          <span className="truncate">{request.name}</span>
        </button>
        <ActionMenu
          label={`Actions for ${request.name}`}
          actions={[
            { label: 'Rename', run: () => renameNode('request', request.id, request.name) },
            { label: 'Move', run: move },
            { label: 'Delete', run: () => deleteNode('request', request.id, request.name), destructive: true }
          ]}
        />
      </div>
    </li>
  )
}

function contents(library: Library, collectionId: string, folderId: string | null, depth: number): ReactNode {
  const folders = library.folders.filter(
    (f: Folder) => f.collectionId === collectionId && f.parentId === folderId
  )
  const requests = library.requests.filter(
    (r) => r.collectionId === collectionId && r.folderId === folderId
  )
  if (!folders.length && !requests.length) {
    return (
      <li role="none" className="py-1 text-xs text-muted-foreground" style={indent(depth + 1)}>
        Empty
      </li>
    )
  }
  return (
    <>
      {folders.map((f) => (
        <Branch key={f.id} id={f.id} name={f.name} kind="folder" depth={depth} location={{ collectionId, folderId: f.id }}>
          {contents(library, collectionId, f.id, depth + 1)}
        </Branch>
      ))}
      {requests.map((r) => (
        <RequestRow key={r.id} request={r} depth={depth} />
      ))}
    </>
  )
}

export function CollectionsPanel() {
  const library = useLibraryStore((s) => s.library)
  if (!library) return null

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 gap-1.5 p-2">
        <Button variant="outline" size="sm" className="min-w-0 flex-1 text-xs" onClick={newCollection}>
          <Plus /> New collection
        </Button>
        <Button variant="outline" size="sm" className="text-xs" onClick={openImport}>
          <Upload /> Import
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-1 pb-2">
        {library.collections.length === 0 ? (
          <EmptyState
            icon={FolderTree}
            title="No collections"
            description="Create one, or press Ctrl+S to save the current request."
          />
        ) : (
          <ul role="tree" aria-label="Collections">
            {library.collections.map((c) => (
              <Branch key={c.id} id={c.id} name={c.name} kind="collection" depth={0} location={{ collectionId: c.id, folderId: null }}>
                {contents(library, c.id, null, 1)}
              </Branch>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
