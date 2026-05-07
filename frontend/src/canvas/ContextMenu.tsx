import { useEffect, useRef } from 'react'
import { useUIStore } from '../store/uiStore'

const MENU_WIDTH = 160
const MENU_ITEM_HEIGHT = 32

export function ContextMenu() {
  const cm = useUIStore((s) => s.contextMenu)
  const hide = useUIStore((s) => s.hideContextMenu)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!cm) return
    const onMouseDown = (e: MouseEvent) => {
      if (ref.current && ref.current.contains(e.target as Node)) return
      hide()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide()
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [cm, hide])

  if (!cm) return null

  // keep menu inside viewport
  const maxLeft = window.innerWidth - MENU_WIDTH - 8
  const maxTop = window.innerHeight - cm.items.length * MENU_ITEM_HEIGHT - 8
  const left = Math.min(cm.x, Math.max(8, maxLeft))
  const top = Math.min(cm.y, Math.max(8, maxTop))

  return (
    <div
      ref={ref}
      className="fixed z-[60] bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[160px] text-sm"
      style={{ left, top }}
    >
      {cm.items.map((item, i) => (
        <button
          key={i}
          disabled={item.disabled}
          onClick={() => {
            item.onClick()
            hide()
          }}
          className={`w-full px-3 py-1.5 text-left flex items-center gap-2 transition-colors ${
            item.disabled
              ? 'text-gray-300 cursor-not-allowed'
              : item.danger
                ? 'text-red-600 hover:bg-red-50'
                : 'text-gray-700 hover:bg-gray-100'
          }`}
        >
          {item.icon}
          <span className="flex-1">{item.label}</span>
        </button>
      ))}
    </div>
  )
}
