import { create } from 'zustand'

export type Modal =
  | { type: 'name'; title: string; initial: string; onSubmit: (name: string) => void }
  | { type: 'confirm'; title: string; message: string; confirmLabel: string; onConfirm: () => void }
  | { type: 'save' }
  | { type: 'move'; requestId: string }
  | { type: 'variables'; environmentId: string }
  | { type: 'import' }
  | { type: 'export'; collectionId: string; name: string }
  | { type: 'curl' }
  | { type: 'notice'; title: string; messages: string[] }
  | { type: 'error'; message: string }

interface ModalState {
  modal: Modal | null
  /** Changes with every dialog, so one that is still fading out cannot dismiss the next. */
  instance: number
  /** Set once there are edits that a stray click or Escape should not lose. */
  locked: boolean
  lock: () => void
  open: (modal: Modal) => void
  close: () => void
}

export const useModalStore = create<ModalState>()((set) => ({
  modal: null,
  instance: 0,
  locked: false,
  lock: () => set({ locked: true }),
  open: (modal) => set(({ instance }) => ({ modal, locked: false, instance: instance + 1 })),
  close: () => set({ modal: null, locked: false })
}))
