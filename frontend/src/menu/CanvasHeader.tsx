import { ArrowLeft, Save } from 'lucide-react'
import { useCanvasStore } from '../store/canvasStore'

export function CanvasHeader() {
  const projectName = useCanvasStore((s) => s.projectName)
  const dirty = useCanvasStore((s) => s.dirty)
  const saveProject = useCanvasStore((s) => s.saveProject)
  const closeProject = useCanvasStore((s) => s.closeProject)

  if (!projectName) return null

  const handleBack = () => {
    if (dirty) {
      const ok = window.confirm('有未保存的修改，确定返回主页吗？')
      if (!ok) return
    }
    closeProject()
  }

  const handleSave = () => {
    saveProject().catch((e) => alert(`保存失败：${String(e)}`))
  }

  return (
    <div className="absolute top-4 left-4 z-40 flex items-center gap-2 bg-white/95 backdrop-blur border border-gray-200 rounded-xl shadow-sm px-2 py-1.5">
      <button
        onClick={handleBack}
        className="px-2.5 py-1.5 text-sm rounded-md hover:bg-gray-100 text-gray-700 inline-flex items-center gap-1.5"
        title="返回主页"
      >
        <ArrowLeft size={14} /> 返回
      </button>
      <div className="w-px h-5 bg-gray-200" />
      <div className="px-2 text-sm text-gray-700">
        {projectName}
        {dirty && <span className="ml-1 text-orange-500">●</span>}
      </div>
      <button
        onClick={handleSave}
        disabled={!dirty}
        className={`px-2.5 py-1.5 text-sm rounded-md inline-flex items-center gap-1.5 ${
          dirty
            ? 'hover:bg-gray-100 text-gray-700'
            : 'text-gray-300 cursor-not-allowed'
        }`}
        title="保存（⌘S）"
      >
        <Save size={14} /> 保存
      </button>
    </div>
  )
}
