import { useEffect } from 'react'
import { HomePage } from './menu/HomePage'
import { CanvasHeader } from './menu/CanvasHeader'
import { BottomBar } from './menu/BottomBar'
import { Canvas } from './canvas/Canvas'
import { ContextMenu } from './canvas/ContextMenu'
import { GenerateDialog } from './canvas/nodes/GenerateDialog'
import { BatchGenerateDialog } from './canvas/nodes/BatchGenerateDialog'
import { CompositionPlanDialog } from './canvas/nodes/CompositionPlanDialog'
import { LibraryPanel } from './library/LibraryPanel'
import { ToastContainer } from './menu/ToastContainer'
import { useCanvasStore } from './store/canvasStore'
import { useLibraryStore } from './store/libraryStore'
import { useGlobalHotkeys } from './hooks/useHotkeys'

function readHashProject(): string | null {
  const m = window.location.hash.match(/proj=([^&]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

export default function App() {
  const projectName = useCanvasStore((s) => s.projectName)
  const dirty = useCanvasStore((s) => s.dirty)
  const loadProject = useCanvasStore((s) => s.loadProject)
  const closeProject = useCanvasStore((s) => s.closeProject)
  const refreshLibrary = useLibraryStore((s) => s.refresh)

  useGlobalHotkeys()

  useEffect(() => {
    refreshLibrary().catch(() => {})
    const initial = readHashProject()
    if (initial) loadProject(initial).catch(() => {})

    const onHash = () => {
      const target = readHashProject()
      const current = useCanvasStore.getState().projectName
      if (target && target !== current) {
        loadProject(target).catch(() => {})
      } else if (!target && current) {
        closeProject()
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [loadProject, closeProject, refreshLibrary])

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  return (
    <div className="h-screen w-screen relative bg-gray-50 overflow-hidden">
      {projectName ? (
        <>
          <Canvas />
          <CanvasHeader />
          <BottomBar />
        </>
      ) : (
        <HomePage />
      )}

      {/* global overlays */}
      <LibraryPanel />
      <GenerateDialog />
      <BatchGenerateDialog />
      <CompositionPlanDialog />
      <ContextMenu />
      <ToastContainer />
    </div>
  )
}
