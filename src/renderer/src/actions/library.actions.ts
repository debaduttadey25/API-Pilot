import type { Library, NodeKind } from '@shared/library'
import type { RequestDraft } from '@shared/request'
import { newDraft } from '@/lib/request'
import { libraryApi, savedApi, unwrap } from '@/services/library.service'
import { useLibraryStore } from '@/stores/library.store'
import { useModalStore } from '@/stores/modal.store'
import { isDirty, useRequestStore } from '@/stores/request.store'
import { useUiStore } from '@/stores/ui.store'

export interface Location {
  collectionId: string
  folderId: string | null
}

const modal = () => useModalStore.getState()
const editor = () => useRequestStore.getState()

/** Every change goes through here: run it, show what went wrong, refresh the tree. */
async function run(task: () => Promise<unknown>, workspaceId?: string): Promise<void> {
  try {
    await task()
    const library = await useLibraryStore.getState().load(workspaceId)
    const { saved } = editor()
    if (saved && !library.requests.some((r) => r.id === saved.id)) editor().detach()
  } catch (error) {
    modal().open({ type: 'error', message: (error as Error).message })
  }
}

/** Asks before throwing away unsaved work. */
export function guardUnsaved(then: () => void): void {
  if (!isDirty(editor())) return then()
  modal().open({
    type: 'confirm',
    title: 'Discard unsaved changes?',
    message: 'The request in the editor has changes that are not saved.',
    confirmLabel: 'Discard',
    onConfirm: then
  })
}

export const loadLibrary = (): Promise<void> => run(async () => {})

export function newRequest(): void {
  guardUnsaved(() => editor().replace(newDraft(), null))
}

export function openRequest(id: string): void {
  if (editor().saved?.id === id) return
  guardUnsaved(() => {
    void run(async () => {
      const { name, draft } = await unwrap(savedApi().get(id))
      editor().replace(draft, { id, name })
    })
  })
}

export async function saveRequest(): Promise<void> {
  const { saved, draft } = editor()
  if (!saved) return modal().open({ type: 'save' })
  await run(async () => {
    await unwrap(savedApi().update(saved.id, draft))
    // The draft that was sent, so edits made while saving still count as unsaved.
    editor().markSaved(draft, saved)
  })
}

async function createSaved(location: Location, name: string, draft: RequestDraft): Promise<void> {
  const id = await unwrap(savedApi().create({ ...location, name, draft }))
  useUiStore.getState().expand([location.collectionId, location.folderId ?? location.collectionId])
  editor().markSaved(draft, { id, name })
}

export async function saveRequestAs(
  name: string,
  destination: Location | { newCollection: string }
): Promise<void> {
  const { draft } = editor()
  await run(async () => {
    let location: Location
    if ('newCollection' in destination) {
      const workspaceId = useLibraryStore.getState().library!.workspaceId
      const collectionId = await unwrap(
        libraryApi().create({ kind: 'collection', workspaceId, name: destination.newCollection })
      )
      location = { collectionId, folderId: null }
    } else {
      location = destination
    }
    await createSaved(location, name, draft)
  })
}

/** A blank request saved straight into a collection or folder, then opened. */
export function newRequestIn(location: Location): void {
  guardUnsaved(() => {
    modal().open({
      type: 'name',
      title: 'New request',
      initial: 'New request',
      onSubmit: (name) =>
        void run(async () => {
          const draft = newDraft()
          editor().replace(draft, null)
          await createSaved(location, name, draft)
        })
    })
  })
}

export function newCollection(): void {
  modal().open({
    type: 'name',
    title: 'New collection',
    initial: 'New collection',
    onSubmit: (name) =>
      void run(async () => {
        const { library } = useLibraryStore.getState()
        const id = await unwrap(
          libraryApi().create({ kind: 'collection', workspaceId: library!.workspaceId, name })
        )
        useUiStore.getState().expand([id])
        useUiStore.getState().showSection('collections')
      })
  })
}

export function newFolder({ collectionId, folderId }: Location): void {
  modal().open({
    type: 'name',
    title: 'New folder',
    initial: 'New folder',
    onSubmit: (name) =>
      void run(async () => {
        const id = await unwrap(
          libraryApi().create({ kind: 'folder', collectionId, parentId: folderId, name })
        )
        useUiStore.getState().expand([collectionId, folderId ?? collectionId, id])
      })
  })
}

export function renameNode(kind: NodeKind, id: string, current: string): void {
  modal().open({
    type: 'name',
    title: `Rename ${kind}`,
    initial: current,
    onSubmit: (name) =>
      void run(async () => {
        await unwrap(libraryApi().rename(kind, id, name))
        const { saved } = editor()
        if (saved?.id === id) useRequestStore.setState({ saved: { id, name } })
      })
  })
}

const CONTENTS: Record<NodeKind, string> = {
  workspace: ' and every collection in it',
  collection: ' and every folder and request in it',
  folder: ' and everything in it',
  request: '',
  environment: ' and its variables'
}

export function deleteNode(kind: NodeKind, id: string, name: string): void {
  modal().open({
    type: 'confirm',
    title: `Delete ${kind}?`,
    message: `"${name}"${CONTENTS[kind]} will be permanently deleted. This cannot be undone.`,
    confirmLabel: 'Delete',
    onConfirm: () => void run(() => unwrap(libraryApi().remove(kind, id)))
  })
}

export function moveRequest(id: string, { collectionId, folderId }: Location): Promise<void> {
  return run(async () => {
    await unwrap(savedApi().move(id, collectionId, folderId))
    useUiStore.getState().expand([collectionId, folderId ?? collectionId])
  })
}

export function switchWorkspace(workspaceId: string): void {
  const change = (): void => {
    // A saved request belongs to the workspace being left; an unsaved one travels along.
    if (editor().saved) editor().replace(newDraft(), null)
    void run(async () => {}, workspaceId)
  }
  if (editor().saved) guardUnsaved(change)
  else change()
}

export function newWorkspace(): void {
  modal().open({
    type: 'name',
    title: 'New workspace',
    initial: 'New workspace',
    onSubmit: (name) =>
      void (async () => {
        try {
          switchWorkspace(await unwrap(libraryApi().create({ kind: 'workspace', name })))
        } catch (error) {
          modal().open({ type: 'error', message: (error as Error).message })
        }
      })()
  })
}

/** Every place a request can live, with folders listed under their collection. */
export function destinations(library: Library): (Location & { label: string })[] {
  return library.collections.flatMap((collection) => {
    const walk = (parentId: string | null, path: string): (Location & { label: string })[] =>
      library.folders
        .filter((f) => f.collectionId === collection.id && f.parentId === parentId)
        .flatMap((f) => {
          const label = `${path} / ${f.name}`
          return [{ collectionId: collection.id, folderId: f.id, label }, ...walk(f.id, label)]
        })
    return [
      { collectionId: collection.id, folderId: null, label: collection.name },
      ...walk(null, collection.name)
    ]
  })
}
