import { create } from 'zustand'
import type { ReactElement } from 'react'
import type { CompositionPlan } from '../types'

export interface MarqueeBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface CompositionPlanCtx {
  textNodeId: string
  plan: CompositionPlan
}

export interface ContextMenuItem {
  label: string
  icon?: ReactElement | null
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}

export interface ContextMenuState {
  x: number
  y: number
  items: ContextMenuItem[]
}

export type ToolMode = 'select' | 'pan'

interface UIState {
  editingNodeId: string | null
  spaceDown: boolean
  marquee: MarqueeBox | null
  libraryOpen: boolean
  generateDialogNodeId: string | null
  batchGenerateNodeIds: string[] | null
  contextMenu: ContextMenuState | null
  compositionPlanCtx: CompositionPlanCtx | null
  audioEditNodeId: string | null
  toolMode: ToolMode

  setEditingNode: (id: string | null) => void
  setSpaceDown: (v: boolean) => void
  setMarquee: (m: MarqueeBox | null) => void
  setLibraryOpen: (v: boolean) => void
  toggleLibrary: () => void
  openGenerateDialog: (nodeId: string) => void
  closeGenerateDialog: () => void
  openBatchGenerateDialog: (ids: string[]) => void
  closeBatchGenerateDialog: () => void
  openCompositionPlanDialog: (ctx: CompositionPlanCtx) => void
  closeCompositionPlanDialog: () => void
  openAudioEdit: (nodeId: string) => void
  closeAudioEdit: () => void
  showContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void
  hideContextMenu: () => void
  setToolMode: (m: ToolMode) => void
}

export const useUIStore = create<UIState>((set, get) => ({
  editingNodeId: null,
  spaceDown: false,
  marquee: null,
  libraryOpen: false,
  generateDialogNodeId: null,
  batchGenerateNodeIds: null,
  contextMenu: null,
  compositionPlanCtx: null,
  audioEditNodeId: null,
  toolMode: 'select',

  setEditingNode: (id) => set({ editingNodeId: id }),
  setSpaceDown: (v) => set({ spaceDown: v }),
  setMarquee: (m) => set({ marquee: m }),
  setLibraryOpen: (v) => set({ libraryOpen: v }),
  toggleLibrary: () => set({ libraryOpen: !get().libraryOpen }),
  openGenerateDialog: (nodeId) => set({ generateDialogNodeId: nodeId }),
  closeGenerateDialog: () => set({ generateDialogNodeId: null }),
  openBatchGenerateDialog: (ids) => set({ batchGenerateNodeIds: ids }),
  closeBatchGenerateDialog: () => set({ batchGenerateNodeIds: null }),
  openCompositionPlanDialog: (ctx) => set({ compositionPlanCtx: ctx }),
  closeCompositionPlanDialog: () => set({ compositionPlanCtx: null }),
  openAudioEdit: (nodeId) => set({ audioEditNodeId: nodeId }),
  closeAudioEdit: () => set({ audioEditNodeId: null }),
  showContextMenu: (x, y, items) => set({ contextMenu: { x, y, items } }),
  hideContextMenu: () => set({ contextMenu: null }),
  setToolMode: (m) => set({ toolMode: m }),
}))
