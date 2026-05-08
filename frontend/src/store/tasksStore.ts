import { create } from 'zustand'

export type TaskKind =
  | 'speech'
  | 'music'
  | 'music_plan'
  | 'sfx'
  | 'stems'
  | 'voice_design'
export type TaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'

export interface TaskItem {
  id: string
  kind: TaskKind
  label: string // human-readable, e.g. text snippet or filename
  status: TaskStatus
  // canvas-side reference: the audio placeholder node id (or text node for voice_design)
  audioNodeId?: string | null
  textNodeId?: string | null
  // for cancellation
  controller?: AbortController
  // for diagnostics
  error?: string | null
  startedAt: number
  finishedAt?: number | null
}

const KIND_LABEL: Record<TaskKind, string> = {
  speech: '语音',
  music: '音乐',
  music_plan: '音乐(plan)',
  sfx: '音效',
  stems: '分轨',
  voice_design: '音色设计',
}

export function taskKindLabel(kind: TaskKind): string {
  return KIND_LABEL[kind]
}

interface TasksState {
  tasks: TaskItem[]
  addTask: (
    init: Pick<TaskItem, 'kind' | 'label'> &
      Partial<
        Pick<TaskItem, 'audioNodeId' | 'textNodeId' | 'controller' | 'status'>
      >,
  ) => string
  updateTask: (id: string, patch: Partial<TaskItem>) => void
  removeTask: (id: string) => void
  cancelTask: (id: string) => void
  clearFinished: () => void
}

const newTaskId = () =>
  `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

export const useTasksStore = create<TasksState>((set, get) => ({
  tasks: [],
  addTask: (init) => {
    const id = newTaskId()
    const task: TaskItem = {
      id,
      kind: init.kind,
      label: init.label,
      status: init.status ?? 'running',
      audioNodeId: init.audioNodeId ?? null,
      textNodeId: init.textNodeId ?? null,
      controller: init.controller,
      error: null,
      startedAt: Date.now(),
      finishedAt: null,
    }
    set((s) => ({ tasks: [...s.tasks, task] }))
    return id
  },
  updateTask: (id, patch) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    })),
  removeTask: (id) =>
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
  cancelTask: (id) => {
    const task = get().tasks.find((t) => t.id === id)
    if (!task || (task.status !== 'running' && task.status !== 'queued')) return
    task.controller?.abort()
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id
          ? { ...t, status: 'cancelled', finishedAt: Date.now() }
          : t,
      ),
    }))
  },
  clearFinished: () =>
    set((s) => ({
      tasks: s.tasks.filter(
        (t) => t.status === 'running' || t.status === 'queued',
      ),
    })),
}))
