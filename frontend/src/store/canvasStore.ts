import { create } from 'zustand'
import type { CanvasDoc, CanvasNode, Viewport } from '../types'
import { EMPTY_CANVAS } from '../types'
import { getCanvas, putCanvas } from '../api/projects'

interface CanvasState {
  projectName: string | null
  viewport: Viewport
  nodes: CanvasNode[]
  selection: Set<string>
  dirty: boolean
  loading: boolean
  error: string | null

  loadProject: (name: string) => Promise<void>
  closeProject: () => void
  saveProject: () => Promise<void>

  setViewport: (v: Viewport) => void
  setNodes: (nodes: CanvasNode[]) => void
  upsertNode: (node: CanvasNode) => void
  removeNodes: (ids: string[]) => void
  patchNode: <T extends CanvasNode>(id: string, patch: Partial<T>) => void
  patchNodes: (
    updates: Array<{ id: string; x?: number; y?: number }>,
  ) => void
  setSelection: (ids: string[]) => void
  toggleSelection: (id: string, additive: boolean) => void
}

export const useCanvasStore = create<CanvasState>((set, get) => ({
  projectName: null,
  viewport: { ...EMPTY_CANVAS.viewport },
  nodes: [],
  selection: new Set(),
  dirty: false,
  loading: false,
  error: null,

  loadProject: async (name) => {
    set({ loading: true, error: null })
    try {
      const doc = await getCanvas(name)
      set({
        projectName: name,
        viewport: doc.viewport,
        nodes: doc.nodes,
        selection: new Set(),
        dirty: false,
        loading: false,
      })
      window.location.hash = `proj=${encodeURIComponent(name)}`
    } catch (e) {
      set({ loading: false, error: String(e) })
      throw e
    }
  },

  closeProject: () => {
    set({
      projectName: null,
      viewport: { ...EMPTY_CANVAS.viewport },
      nodes: [],
      selection: new Set(),
      dirty: false,
    })
    if (window.location.hash) window.location.hash = ''
  },

  saveProject: async () => {
    const { projectName, viewport, nodes } = get()
    if (!projectName) return
    // pending audio nodes are transient placeholders for in-flight generations;
    // exclude them from disk so a Ctrl+S during generation doesn't persist a stuck node.
    const persistable = nodes.filter(
      (n) => !(n.kind === 'audio' && n.status === 'pending'),
    )
    const doc: CanvasDoc = { version: 1, viewport, nodes: persistable }
    await putCanvas(projectName, doc)
    set({ dirty: false })
  },

  setViewport: (v) => set({ viewport: v, dirty: true }),
  setNodes: (nodes) => set({ nodes, dirty: true }),
  upsertNode: (node) =>
    set((s) => {
      const idx = s.nodes.findIndex((n) => n.id === node.id)
      const next = idx >= 0 ? [...s.nodes] : [...s.nodes, node]
      if (idx >= 0) next[idx] = node
      return { nodes: next, dirty: true }
    }),
  removeNodes: (ids) =>
    set((s) => {
      const set_ = new Set(ids)
      const nextSel = new Set([...s.selection].filter((id) => !set_.has(id)))
      return {
        nodes: s.nodes.filter((n) => !set_.has(n.id)),
        selection: nextSel,
        dirty: true,
      }
    }),
  patchNode: (id, patch) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? ({ ...n, ...patch } as CanvasNode) : n,
      ),
      dirty: true,
    })),
  patchNodes: (updates) =>
    set((s) => {
      if (updates.length === 0) return {}
      const map = new Map(updates.map((u) => [u.id, u]))
      return {
        nodes: s.nodes.map((n) => {
          const u = map.get(n.id)
          if (!u) return n
          return {
            ...n,
            x: u.x ?? n.x,
            y: u.y ?? n.y,
          } as CanvasNode
        }),
        dirty: true,
      }
    }),
  setSelection: (ids) => set({ selection: new Set(ids) }),
  toggleSelection: (id, additive) =>
    set((s) => {
      if (!additive) return { selection: new Set([id]) }
      const next = new Set(s.selection)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return { selection: next }
    }),
}))
