import { useEffect, useState } from 'react'
import { Sparkles, X, Loader2 } from 'lucide-react'
import type { AudioNode, TextNode } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'
import { useUIStore } from '../../store/uiStore'
import { useLibraryStore } from '../../store/libraryStore'
import { generateSpeech, voiceDesign } from '../../api/generate'
import { newId } from '../../utils/id'
import { findFreeAudioSlot } from '../../utils/layout'

const SUBTYPE_LABEL: Record<string, string> = {
  speech: '语音',
  voice_desc: '音色描述',
  sfx_desc: '音效描述',
  music_desc: '音乐描述',
  music_lyrics: '音乐歌词',
}

export function GenerateDialog() {
  const nodeId = useUIStore((s) => s.generateDialogNodeId)
  if (!nodeId) return null
  return <GenerateDialogInner key={nodeId} nodeId={nodeId} />
}

function GenerateDialogInner({ nodeId }: { nodeId: string }) {
  const close = useUIStore((s) => s.closeGenerateDialog)
  const node = useCanvasStore((s) => s.nodes.find((n) => n.id === nodeId))
  const projectName = useCanvasStore((s) => s.projectName)
  const patchNode = useCanvasStore((s) => s.patchNode)
  const upsertNode = useCanvasStore((s) => s.upsertNode)
  const voices = useLibraryStore((s) => s.voices)
  const refreshLib = useLibraryStore((s) => s.refresh)

  const [voiceId, setVoiceId] = useState<string>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    return n && n.kind === 'text' ? (n.voiceLibraryId ?? '') : ''
  })
  const [voiceName, setVoiceName] = useState<string>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text' && n.subtype === 'voice_desc') {
      return `designed-${Date.now().toString(36).slice(-4)}`
    }
    return ''
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close, submitting])

  if (!node || node.kind !== 'text') return null

  const subtype = node.subtype
  const text = node.text.trim()
  const generatable = subtype === 'speech' || subtype === 'voice_desc'

  const handleSubmit = async () => {
    if (!projectName) return
    if (!text) {
      setError('文字内容为空')
      return
    }
    setSubmitting(true)
    setError(null)

    try {
      if (subtype === 'speech') {
        if (!voiceId) {
          setError('请先选择音色')
          setSubmitting(false)
          return
        }
        patchNode<TextNode>(node.id, {
          status: 'pending',
          voiceLibraryId: voiceId,
        })
        const res = await generateSpeech({
          projectName,
          text,
          voiceLibraryId: voiceId,
          paramOverrides: node.paramOverrides ?? null,
        })
        patchNode<TextNode>(node.id, { status: 'ready' })
        const slot = findFreeAudioSlot(
          node,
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
          exportName: node.exportName ?? null,
          collapsed: true,
        }
        upsertNode(audio)
        close()
      } else if (subtype === 'voice_desc') {
        if (!voiceName.trim()) {
          setError('请输入音色名称')
          setSubmitting(false)
          return
        }
        patchNode<TextNode>(node.id, { status: 'pending' })
        const entry = await voiceDesign({
          description: text,
          name: voiceName.trim(),
        })
        patchNode<TextNode>(node.id, { status: 'ready' })
        await refreshLib()
        close()
        alert(`已设计音色：${entry.name}`)
      }
    } catch (e) {
      patchNode<TextNode>(node.id, { status: 'failed' })
      setError(`生成失败：${String(e)}`)
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-sm flex items-center justify-center">
      <div
        className="bg-white rounded-2xl shadow-2xl w-[480px] max-w-[90vw] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <h3 className="text-base font-semibold text-gray-800">
            生成 · {SUBTYPE_LABEL[subtype] ?? subtype}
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
              文字内容
            </label>
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 max-h-32 overflow-y-auto whitespace-pre-wrap">
              {text || (
                <span className="text-gray-300 italic">（空）</span>
              )}
            </div>
          </div>

          {!generatable && (
            <div className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              v1 仅支持「语音」和「音色描述」两种类型生成
            </div>
          )}

          {subtype === 'speech' && (
            <div>
              <label className="text-xs text-gray-500 mb-1 block">音色</label>
              <select
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                <option value="">（请选择音色）</option>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {originLabel(v.origin)}
                  </option>
                ))}
              </select>
              {voices.length === 0 && (
                <div className="text-xs text-gray-400 mt-1">
                  音色库为空，先到底部「音色库」面板点「同步预设」
                </div>
              )}
            </div>
          )}

          {subtype === 'voice_desc' && (
            <div>
              <label className="text-xs text-gray-500 mb-1 block">
                新音色名称
              </label>
              <input
                type="text"
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                placeholder="给这个新设计的音色取个名字"
                className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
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
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={!generatable || submitting}
            className="px-4 py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 inline-flex items-center gap-1.5"
          >
            {submitting ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            {submitting ? '生成中…' : '生成'}
          </button>
        </div>
      </div>
    </div>
  )
}

function originLabel(o: string): string {
  if (o === 'preset') return '预设'
  if (o === 'cloned') return '克隆'
  if (o === 'designed') return '设计'
  return o
}
