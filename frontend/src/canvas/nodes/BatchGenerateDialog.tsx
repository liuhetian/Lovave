import { useEffect, useMemo, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import type { TextNode } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'
import { useUIStore } from '../../store/uiStore'
import { useLibraryStore } from '../../store/libraryStore'
import { runSpeechGeneration } from './musicActions'

export function BatchGenerateDialog() {
  const ids = useUIStore((s) => s.batchGenerateNodeIds)
  if (!ids) return null
  return <BatchGenerateDialogInner key={ids.join(',')} ids={ids} />
}

function BatchGenerateDialogInner({ ids }: { ids: string[] }) {
  const close = useUIStore((s) => s.closeBatchGenerateDialog)
  const projectName = useCanvasStore((s) => s.projectName)
  const nodesAll = useCanvasStore((s) => s.nodes)
  const patchNode = useCanvasStore((s) => s.patchNode)
  const voices = useLibraryStore((s) => s.voices)

  const targets: TextNode[] = useMemo(() => {
    const set = new Set(ids)
    return nodesAll.filter(
      (n): n is TextNode =>
        set.has(n.id) &&
        n.kind === 'text' &&
        n.subtype === 'speech' &&
        n.text.trim() !== '',
    )
  }, [ids, nodesAll])

  const [voiceId, setVoiceId] = useState(
    () => targets[0]?.voiceLibraryId ?? '',
  )
  const [count, setCount] = useState<number>(1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close])

  const total = targets.length
  const skipped = ids.length - total

  const handleSubmit = () => {
    if (!projectName) return
    if (!voiceId) {
      setError('请先选择音色')
      return
    }
    if (total === 0) {
      setError('没有可生成的语音节点（需 subtype=speech 且文字非空）')
      return
    }
    setError(null)

    // persist voiceLibraryId on each text node so findRelated can later match
    for (const t of targets) {
      patchNode<TextNode>(t.id, { voiceLibraryId: voiceId })
    }
    // re-read to pick up the patched voiceLibraryId before kicking generation
    const fresh = useCanvasStore
      .getState()
      .nodes.filter((n): n is TextNode =>
        targets.some((t) => t.id === n.id) && n.kind === 'text',
      )
    for (const t of fresh) {
      for (let i = 0; i < count; i++) {
        runSpeechGeneration(t, voiceId, t.paramOverrides ?? null, {
          quiet: true,
        })
      }
    }
    close()
  }

  return (
    <div className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-sm flex items-center justify-center">
      <div
        className="bg-white rounded-2xl shadow-2xl w-[520px] max-w-[90vw] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <h3 className="text-base font-semibold text-gray-800">
            批量生成语音 · {total} 条
            {skipped > 0 && (
              <span className="ml-2 text-xs text-amber-500 font-normal">
                （已跳过 {skipped} 条非 speech / 空文本）
              </span>
            )}
          </h3>
          <button
            onClick={close}
            className="p-1 rounded hover:bg-gray-100 text-gray-500"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs text-gray-500 mb-1 block">
              统一使用的音色
            </label>
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
            >
              <option value="">（请选择音色）</option>
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto divide-y divide-gray-100">
            {targets.map((t) => (
              <div
                key={t.id}
                className="px-3 py-2 text-xs flex items-center gap-2"
              >
                <span className="w-2 h-2 rounded-full bg-gray-300 shrink-0" />
                <span className="text-gray-400 w-24 truncate shrink-0">
                  {t.exportName?.trim() || '（未命名）'}
                </span>
                <span className="text-gray-700 truncate flex-1">{t.text}</span>
              </div>
            ))}
            {targets.length === 0 && (
              <div className="px-3 py-4 text-xs text-gray-400 text-center">
                选区里没有可生成的语音节点
              </div>
            )}
          </div>

          <div>
            <label className="text-xs text-gray-500 mb-1 block">
              每条生成次数
            </label>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCount(n)}
                  className={`flex-1 px-2 py-1.5 text-sm rounded-lg border transition-colors ${
                    count === n
                      ? 'bg-blue-500 text-white border-blue-500'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            {count > 1 && (
              <div className="text-[10px] text-gray-400 mt-1">
                共 {total} × {count} = {total * count} 次生成
              </div>
            )}
          </div>

          <div className="text-xs text-gray-500">
            点「生成」会立即在画布各文字节点旁创建占位卡片，弹窗自动关闭，生成完成各自变成可播放音频。失败的占位会变红色，可在画布上直接看到。
          </div>

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gray-100 flex justify-end gap-2">
          <button
            onClick={close}
            className="px-4 py-2 text-sm rounded-lg text-gray-600 hover:bg-gray-100"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={total === 0}
            className="px-4 py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 inline-flex items-center gap-1.5"
          >
            <Sparkles size={14} />
            生成 {total * count} 条
          </button>
        </div>
      </div>
    </div>
  )
}
