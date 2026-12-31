import { create } from 'zustand'

export type Modal =
  | { type: 'name'; title: string; initial: string; onSubmit: (name: string) => void }
  | { type: 'confirm'; title: string; message: string; confirmLabel: string; onConfirm: () => void }
  | { type: 'save' }
  | { type: 'move'; requestId: string }
  | { type: 'error'; message: string }

interface ModalState {
  modal: Modal | null
  open: (modal: Modal) => void
  close: () => void
}

export const useModalStore = create<ModalState>()((set) => ({
  modal: null,
  open: (modal) => set({ modal }),
  close: () => set({ modal: null })
}))
