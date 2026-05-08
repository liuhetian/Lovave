import { useEffect, useRef, useState } from 'react'
import {
  ListTodo,
  Loader2,
  CheckCircle2,
  XCircle,
  Ban,
  Clock,
  X,
  ChevronDown,
} from 'lucide-react'
import { taskKindLabel, useTasksStore, type TaskItem } from '../store/tasksStore'

const FINISHED_STATUSES: TaskItem['status'][] = ['done', 'cancelled', 'failed']

export function TaskQueueBar() {
  const tasks = useTasksStore((s) => s.tasks)
  const cancelTask = useTasksStore((s) => s.cancelTask)
  const clearFinished = useTasksStore((s) => s.clearFinished)
  const removeTask = useTasksStore((s) => s.removeTask)
  const [open, setOpen] = useState(false)
  // auto-prune done tasks after a short hold so the bar doesn't accumulate green checkmarks
  const lastSweep = useRef(0)
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now()
      if (now - lastSweep.current < 1000) return
      lastSweep.current = now
      const stale = useTasksStore
        .getState()
        .tasks.filter(
          (t) =>
            t.status === 'done' &&
            t.finishedAt &&
            now - t.finishedAt > 4000,
        )
      stale.forEach((t) => removeTask(t.id))
    }, 1500)
    return () => clearInterval(id)
  }, [removeTask])

  if (tasks.length === 0) return null

  const running = tasks.filter((t) => t.status === 'running')
  const queued = tasks.filter((t) => t.status === 'queued')
  const active = running.length + queued.length
  const finished = tasks.filter((t) => FINISHED_STATUSES.includes(t.status))
  const failedCount = finished.filter((t) => t.status === 'failed').length
  const progressPct =
    tasks.length === 0 ? 0 : ((tasks.length - active) / tasks.length) * 100

  const summary =
    active > 0
      ? `${running.length}${queued.length > 0 ? `+${queued.length}` : ''}${tasks.length > active ? `/${tasks.length}` : ''}`
      : `${finished.length} 完成${failedCount > 0 ? ` · ${failedCount} 失败` : ''}`

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`px-3 py-2 rounded-xl text-sm inline-flex items-center gap-1.5 transition-colors ${
          open ? 'bg-gray-100 text-gray-800' : 'text-gray-700 hover:bg-gray-100'
        }`}
        title={running.length > 0 ? '点击查看任务队列' : '查看最近任务'}
      >
        {active > 0 ? (
          <Loader2 size={16} className="animate-spin text-blue-500" />
        ) : (
          <ListTodo size={16} className="text-gray-500" />
        )}
        <span>{summary}</span>
        {active > 0 && (
          <div className="w-12 h-1 rounded-full bg-gray-200 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </button>

      {open && (
        <div className="absolute bottom-full right-0 mb-2 bg-white border border-gray-200 rounded-2xl shadow-lg w-[360px] max-h-[60vh] overflow-hidden flex flex-col z-50">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
            <span className="text-sm font-medium text-gray-700">任务队列</span>
            <div className="flex items-center gap-1">
              {finished.length > 0 && (
                <button
                  onClick={clearFinished}
                  className="text-[11px] text-gray-500 hover:text-gray-700 px-2 py-0.5 rounded hover:bg-gray-100"
                >
                  清除已完成
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <ChevronDown size={16} />
              </button>
            </div>
          </div>
          <div className="overflow-y-auto divide-y divide-gray-100">
            {tasks
              .slice()
              .sort((a, b) => b.startedAt - a.startedAt)
              .map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  onCancel={() => cancelTask(t.id)}
                  onDismiss={() => removeTask(t.id)}
                />
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

function TaskRow({
  task,
  onCancel,
  onDismiss,
}: {
  task: TaskItem
  onCancel: () => void
  onDismiss: () => void
}) {
  const StatusIcon =
    task.status === 'running'
      ? Loader2
      : task.status === 'queued'
        ? Clock
        : task.status === 'done'
          ? CheckCircle2
          : task.status === 'cancelled'
            ? Ban
            : XCircle
  const iconColor =
    task.status === 'running'
      ? 'text-blue-500'
      : task.status === 'queued'
        ? 'text-gray-400'
        : task.status === 'done'
          ? 'text-emerald-500'
          : task.status === 'cancelled'
            ? 'text-gray-400'
            : 'text-red-500'

  return (
    <div className="px-4 py-2.5 flex items-start gap-2.5">
      <StatusIcon
        size={16}
        className={`${iconColor} mt-0.5 shrink-0 ${task.status === 'running' ? 'animate-spin' : ''}`}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase text-gray-400 tracking-wide">
            {taskKindLabel(task.kind)}
          </span>
          <span className="text-xs text-gray-300">·</span>
          <span className="text-xs text-gray-500 tabular-nums">
            {fmtElapsed(task)}
          </span>
        </div>
        <div className="text-sm text-gray-700 truncate" title={task.label}>
          {task.label}
        </div>
        {task.status === 'failed' && task.error && (
          <div
            className="text-[11px] text-red-500 mt-0.5 max-h-32 overflow-y-auto whitespace-pre-wrap break-all bg-red-50 border border-red-100 rounded px-2 py-1"
            title={task.error}
          >
            {task.error}
          </div>
        )}
      </div>
      {(task.status === 'running' || task.status === 'queued') ? (
        <button
          onClick={onCancel}
          className="text-[11px] text-gray-500 hover:text-red-500 px-2 py-0.5 rounded hover:bg-red-50 shrink-0"
          title="取消并删除占位"
        >
          取消
        </button>
      ) : (
        <button
          onClick={onDismiss}
          className="p-1 rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700 shrink-0"
          title="移出列表"
        >
          <X size={12} />
        </button>
      )}
    </div>
  )
}

function fmtElapsed(t: TaskItem): string {
  if (t.status === 'queued') return '等待中'
  const end = t.finishedAt ?? Date.now()
  const sec = Math.max(0, (end - t.startedAt) / 1000)
  if (sec < 60) return `${sec.toFixed(0)}s`
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}m${s.toString().padStart(2, '0')}s`
}
