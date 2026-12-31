import { create } from 'zustand'

export type Modal =
  | { type: 'name'; title: string; initial: string; onSubmit: (name: string) => void }
  | { type: 'confirm'; title: string; message: string; confirmLabel: string; onConfirm: () => void }
  | { type: 'save' }
  | { type: 'move'; requestId: string }
  | { type: 'variables'; environmentId: string }
  | { type: 'error'; message: string }

interface ModalState {
  modal: Modal | null
  /** Set once there are edits that a stray click or Escape should not lose. */
  locked: boolean
  lock: () => void
  open: (modal: Modal) => void
  close: () => void
}

export const useModalStore = create<ModalState>()((set) => ({
  modal: null,
  locked: false,
  lock: () => set({ locked: true }),
  open: (modal) => set({ modal, locked: false }),
  close: () => set({ modal: null, locked: false })
}))
