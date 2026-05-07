import { useEffect, useMemo, useState } from 'react'
import { Sparkles, X, Loader2 } from 'lucide-react'
import type { AudioNode, TextNode } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'
import { useUIStore } from '../../store/uiStore'
import { useLibraryStore } from '../../store/libraryStore'
import { generateSpeech } from '../../api/generate'
import { newId } from '../../utils/id'
import { findFreeAudioSlot } from '../../utils/layout'

type ItemStatus = 'idle' | 'pending' | 'ready' | 'failed'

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
  const upsertNode = useCanvasStore((s) => s.upsertNode)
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
  const [statuses, setStatuses] = useState<Record<string, ItemStatus>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close, submitting])

  const total = targets.length
  const skipped = ids.length - total
  const doneCount = Object.values(statuses).filter(
    (s) => s === 'ready' || s === 'failed',
  ).length

  const handleSubmit = async () => {
    if (!projectName) return
    if (!voiceId) {
      setError('请先选择音色')
      return
    }
    if (total === 0) {
      setError('没有可生成的语音节点（需 subtype=speech 且文字非空）')
      return
    }
    setSubmitting(true)
    setError(null)
    const init: Record<string, ItemStatus> = {}
    for (const t of targets) init[t.id] = 'pending'
    setStatuses(init)

    const results = await Promise.all(
      targets.map(async (t) => {
        try {
          patchNode<TextNode>(t.id, {
            status: 'pending',
            voiceLibraryId: voiceId,
          })
          const res = await generateSpeech({
            projectName,
            text: t.text.trim(),
            voiceLibraryId: voiceId,
            paramOverrides: t.paramOverrides ?? null,
          })
          patchNode<TextNode>(t.id, { status: 'ready' })
          const slot = findFreeAudioSlot(
            t,
            useCanvasStore.getState().nodes,
          )
          const audio: AudioNode = {
            id: newId('audio'),
            kind: 'audio',
            subtype: 'voice',
            x: slot.x,
            y: slot.y,
            filename: res.filename,
            source: res.source,
            status: 'ready',
            exportName: t.exportName ?? null,
            collapsed: true,
          }
          upsertNode(audio)
          setStatuses((prev) => ({ ...prev, [t.id]: 'ready' }))
          return 'ready' as const
        } catch {
          patchNode<TextNode>(t.id, { status: 'failed' })
          setStatuses((prev) => ({ ...prev, [t.id]: 'failed' }))
          return 'failed' as const
        }
      }),
    )

    setSubmitting(false)
    const failedCnt = results.filter((r) => r === 'failed').length
    if (failedCnt === 0) {
      setTimeout(() => close(), 800)
    } else {
      setError(`生成失败 ${failedCnt} 条，已保留弹窗供查看`)
    }
  }

  const allDone = submitting === false && doneCount > 0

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
            disabled={submitting}
            className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-30"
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
              disabled={submitting}
              className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-gray-50"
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
            {targets.map((t) => {
              const s = statuses[t.id]
              const dot =
                s === 'pending'
                  ? 'bg-blue-400 animate-pulse'
                  : s === 'ready'
                    ? 'bg-emerald-500'
                    : s === 'failed'
                      ? 'bg-red-500'
                      : 'bg-gray-300'
              return (
                <div
                  key={t.id}
                  className="px-3 py-2 text-xs flex items-center gap-2"
                >
                  <span className={`w-2 h-2 rounded-full ${dot}`} />
                  <span className="text-gray-400 w-24 truncate shrink-0">
                    {t.exportName?.trim() || '（未命名）'}
                  </span>
                  <span className="text-gray-700 truncate flex-1">
                    {t.text}
                  </span>
                </div>
              )
            })}
            {targets.length === 0 && (
              <div className="px-3 py-4 text-xs text-gray-400 text-center">
                选区里没有可生成的语音节点
              </div>
            )}
          </div>

          {submitting && (
            <div className="text-xs text-gray-500">
              正在生成 {doneCount}/{total} …
            </div>
          )}

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gray-100 flex justify-end gap-2">
          <button
            onClick={close}
            disabled={submitting}
            className="px-4 py-2 text-sm rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-30"
          >
            {allDone ? '关闭' : '取消'}
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || total === 0}
            className="px-4 py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 inline-flex items-center gap-1.5"
          >
            {submitting ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            {submitting ? '生成中…' : `生成 ${total} 条`}
          </button>
        </div>
      </div>
    </div>
  )
}
