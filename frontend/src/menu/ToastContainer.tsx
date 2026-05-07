import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { useToastStore, type ToastKind } from '../store/toastStore'

const ICON_BY_KIND: Record<
  ToastKind,
  { icon: typeof CheckCircle2; color: string; ring: string }
> = {
  success: {
    icon: CheckCircle2,
    color: 'text-emerald-600',
    ring: 'border-emerald-200 bg-emerald-50',
  },
  error: {
    icon: AlertTriangle,
    color: 'text-rose-600',
    ring: 'border-rose-200 bg-rose-50',
  },
  info: {
    icon: Info,
    color: 'text-blue-600',
    ring: 'border-blue-200 bg-blue-50',
  },
}

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-4 right-4 z-[80] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => {
        const meta = ICON_BY_KIND[t.kind]
        const Icon = meta.icon
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2 min-w-[240px] max-w-[360px] border rounded-lg shadow-md px-3 py-2 text-sm ${meta.ring}`}
          >
            <Icon size={16} className={`mt-0.5 shrink-0 ${meta.color}`} />
            <div className="flex-1 text-gray-800 break-words">{t.message}</div>
            <button
              onClick={() => dismiss(t.id)}
              className="p-0.5 -m-0.5 rounded text-gray-400 hover:text-gray-600 hover:bg-black/5 shrink-0"
              aria-label="dismiss"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
