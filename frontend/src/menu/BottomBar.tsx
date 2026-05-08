import { Mic2, MousePointer2, Hand } from 'lucide-react'
import { useUIStore } from '../store/uiStore'
import { useTasksStore } from '../store/tasksStore'
import { TaskQueueBar } from './TaskQueueBar'

export function BottomBar() {
  const libraryOpen = useUIStore((s) => s.libraryOpen)
  const toggleLibrary = useUIStore((s) => s.toggleLibrary)
  const toolMode = useUIStore((s) => s.toolMode)
  const setToolMode = useUIStore((s) => s.setToolMode)
  const hasTasks = useTasksStore((s) => s.tasks.length > 0)

  return (
    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 bg-white/95 backdrop-blur border border-gray-200 rounded-2xl shadow-md px-1.5 py-1.5 flex items-center gap-1">
      <div className="flex items-center bg-gray-100 rounded-xl p-0.5">
        <button
          onClick={() => setToolMode('select')}
          className={`p-2 rounded-lg transition-colors ${
            toolMode === 'select'
              ? 'bg-white text-gray-800 shadow-sm'
              : 'text-gray-400 hover:text-gray-600'
          }`}
          title="选择模式：点击/拖动选中节点，空白拖动框选 (Tab 切换)"
        >
          <MousePointer2 size={16} />
        </button>
        <button
          onClick={() => setToolMode('pan')}
          className={`p-2 rounded-lg transition-colors ${
            toolMode === 'pan'
              ? 'bg-white text-gray-800 shadow-sm'
              : 'text-gray-400 hover:text-gray-600'
          }`}
          title="平移模式：拖动画布 (Tab 切换)"
        >
          <Hand size={16} />
        </button>
      </div>
      <div className="w-px h-6 bg-gray-200 mx-1" />
      <button
        onClick={toggleLibrary}
        className={`px-3 py-2 rounded-xl text-sm inline-flex items-center gap-1.5 transition-colors ${
          libraryOpen
            ? 'bg-blue-500 text-white hover:bg-blue-600'
            : 'text-gray-700 hover:bg-gray-100'
        }`}
      >
        <Mic2 size={16} />
        音色库
      </button>
      {hasTasks && (
        <>
          <div className="w-px h-6 bg-gray-200 mx-1" />
          <TaskQueueBar />
        </>
      )}
    </div>
  )
}
