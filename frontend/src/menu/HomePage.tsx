import { useEffect, useState } from 'react'
import { FolderOpen, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { ProjectInfo } from '../types'
import { createProject, deleteProject, listProjects } from '../api/projects'
import { useCanvasStore } from '../store/canvasStore'

export function HomePage() {
  const loadProject = useCanvasStore((s) => s.loadProject)
  const [projects, setProjects] = useState<ProjectInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deletingName, setDeletingName] = useState<string | null>(null)

  const refresh = async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await listProjects()
      list.sort((a, b) => b.updatedAt - a.updatedAt)
      setProjects(list)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const handleNew = async () => {
    const name = window.prompt('项目名称（仅字母、数字、下划线、短横线）')
    if (!name) return
    try {
      await createProject(name)
      await loadProject(name)
    } catch (e) {
      alert(`创建失败：${String(e)}`)
    }
  }

  const handleOpen = (name: string) => {
    loadProject(name).catch((e) => alert(`打开失败：${String(e)}`))
  }

  const handleDelete = async (e: React.MouseEvent, name: string) => {
    e.stopPropagation()
    if (!window.confirm(`确认删除画板「${name}」？此操作不可恢复。`)) return
    setDeletingName(name)
    try {
      await deleteProject(name)
      setProjects((prev) => prev.filter((p) => p.name !== name))
    } catch (err) {
      alert(`删除失败：${String(err)}`)
    } finally {
      setDeletingName(null)
    }
  }

  return (
    <div className="h-screen w-screen overflow-y-auto bg-gray-50">
      <div className="max-w-5xl mx-auto px-8 py-12">
        <header className="flex items-end justify-between mb-8">
          <div>
            <h1 className="text-3xl font-semibold text-gray-800">
              11labs 画布
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              选择一个画板进入，或新建一个
            </p>
          </div>
          <button
            onClick={refresh}
            className="text-sm px-3 py-2 rounded-lg text-gray-500 hover:bg-gray-100 inline-flex items-center gap-1.5"
            title="刷新列表"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            刷新
          </button>
        </header>

        {error && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-600">
            加载失败：{error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <button
            onClick={handleNew}
            className="aspect-[4/3] rounded-2xl border-2 border-dashed border-gray-300 hover:border-blue-400 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-gray-400 hover:text-blue-500"
          >
            <Plus size={32} />
            <span className="text-sm">新建画板</span>
          </button>

          {projects.map((p) => (
            <div
              key={p.name}
              role="button"
              tabIndex={0}
              onClick={() => handleOpen(p.name)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleOpen(p.name)
                }
              }}
              className="group relative aspect-[4/3] rounded-2xl bg-white border border-gray-200 hover:border-blue-400 hover:shadow-md transition-all p-5 flex flex-col text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-300"
            >
              <button
                type="button"
                onClick={(e) => handleDelete(e, p.name)}
                disabled={deletingName === p.name}
                title="删除画板"
                className="absolute top-2 right-2 p-1.5 rounded-lg text-gray-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-500 focus:opacity-100 transition-opacity disabled:opacity-50"
              >
                <Trash2 size={16} />
              </button>
              <div className="flex-1 flex items-center justify-center text-gray-300">
                <FolderOpen size={48} />
              </div>
              <div className="mt-3">
                <div className="text-base font-medium text-gray-800 truncate">
                  {p.name}
                </div>
                <div className="text-xs text-gray-400 mt-0.5">
                  {new Date(p.updatedAt * 1000).toLocaleString('zh-CN')}
                </div>
              </div>
            </div>
          ))}
        </div>

        {!loading && projects.length === 0 && (
          <div className="text-center text-sm text-gray-400 mt-8">
            还没有任何画板，点击「新建画板」开始
          </div>
        )}
      </div>
    </div>
  )
}
