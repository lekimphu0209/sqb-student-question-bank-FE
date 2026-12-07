import { create } from 'zustand'

// Cửa sổ chat nổi góc phải dưới (kiểu Messenger): mở từ menu hội thoại
export interface ChatDockState {
  convId: number | null
  minimized: boolean
  open: (convId: number) => void
  close: () => void
  toggleMin: () => void
}

export const useChatDock = create<ChatDockState>((set) => ({
  convId: null,
  minimized: false,
  open: (convId) => set({ convId, minimized: false }),
  close: () => set({ convId: null, minimized: false }),
  toggleMin: () => set((s) => ({ minimized: !s.minimized })),
}))
