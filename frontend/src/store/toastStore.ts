import { create } from 'zustand'

export type ToastKind = 'success' | 'error' | 'info'

export interface Toast {
  id: string
  kind: ToastKind
  message: string
  expiresAt: number
}

interface ToastStore {
  toasts: Toast[]
  push: (kind: ToastKind, message: string, durationMs?: number) => void
  dismiss: (id: string) => void
}

let counter = 0
const newToastId = () => `toast-${Date.now().toString(36)}-${++counter}`

const DEFAULT_DURATION = 3000

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],
  push: (kind, message, durationMs = DEFAULT_DURATION) => {
    const id = newToastId()
    const expiresAt = Date.now() + durationMs
    set((s) => ({ toasts: [...s.toasts, { id, kind, message, expiresAt }] }))
    window.setTimeout(() => get().dismiss(id), durationMs)
  },
  dismiss: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (msg: string, durationMs?: number) =>
    useToastStore.getState().push('success', msg, durationMs),
  error: (msg: string, durationMs?: number) =>
    useToastStore.getState().push('error', msg, durationMs),
  info: (msg: string, durationMs?: number) =>
    useToastStore.getState().push('info', msg, durationMs),
}
