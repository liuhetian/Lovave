import { useEffect } from 'react'
import { useCanvasStore } from '../store/canvasStore'

export function useGlobalHotkeys() {
  const saveProject = useCanvasStore((s) => s.saveProject)
  const removeNodes = useCanvasStore((s) => s.removeNodes)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const inEditor =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        saveProject().catch((err) => console.error('save failed', err))
        return
      }

      if (!inEditor && (e.key === 'Delete' || e.key === 'Backspace')) {
        const sel = useCanvasStore.getState().selection
        if (sel.size > 0) {
          e.preventDefault()
          removeNodes([...sel])
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [saveProject, removeNodes])
}
