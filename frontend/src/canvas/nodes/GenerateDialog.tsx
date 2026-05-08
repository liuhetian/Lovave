import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import type { TextNode } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'
import { useUIStore } from '../../store/uiStore'
import { useLibraryStore } from '../../store/libraryStore'
import {
  DEFAULT_MUSIC_LENGTH_MS,
  DEFAULT_SFX_PROMPT_INFLUENCE,
  MAX_MUSIC_LENGTH_MS,
  MAX_SFX_DURATION_S,
  MIN_MUSIC_LENGTH_MS,
  MIN_SFX_DURATION_S,
  runMusicGenerationFromText,
  runSfxGeneration,
  runSpeechGeneration,
  runVoiceDesign,
} from './musicActions'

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
  const voices = useLibraryStore((s) => s.voices)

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
  const [lengthMs, setLengthMs] = useState<number>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text') {
      return n.paramOverrides?.lengthMs ?? DEFAULT_MUSIC_LENGTH_MS
    }
    return DEFAULT_MUSIC_LENGTH_MS
  })
  const [forceInstrumental, setForceInstrumental] = useState<boolean>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text') {
      return (
        n.paramOverrides?.forceInstrumental ?? n.subtype === 'music_desc'
      )
    }
    return false
  })
  // sfx params: durationSeconds null means "auto" (let API decide).
  const [sfxAuto, setSfxAuto] = useState<boolean>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text') {
      const d = n.paramOverrides?.durationSeconds
      return d === null || d === undefined
    }
    return true
  })
  const [sfxDuration, setSfxDuration] = useState<number>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text') {
      return n.paramOverrides?.durationSeconds ?? 5
    }
    return 5
  })
  const [sfxPromptInfluence, setSfxPromptInfluence] = useState<number>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text') {
      return (
        n.paramOverrides?.promptInfluence ?? DEFAULT_SFX_PROMPT_INFLUENCE
      )
    }
    return DEFAULT_SFX_PROMPT_INFLUENCE
  })
  const [sfxLoop, setSfxLoop] = useState<boolean>(() => {
    const n = useCanvasStore.getState().nodes.find((x) => x.id === nodeId)
    if (n && n.kind === 'text') {
      return n.paramOverrides?.loop ?? false
    }
    return false
  })
  const [count, setCount] = useState<number>(1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close])

  if (!node || node.kind !== 'text') return null

  const subtype = node.subtype
  const text = node.text.trim()
  const isMusic = subtype === 'music_desc' || subtype === 'music_lyrics'
  const isSfx = subtype === 'sfx_desc'
  const SFX_PROMPT_MAX = 450
  const VOICE_DESC_MIN = 20
  const sfxOver = isSfx && text.length > SFX_PROMPT_MAX
  const generatable =
    (subtype === 'speech' || subtype === 'voice_desc' || isMusic || isSfx) &&
    !sfxOver

  const handleSubmit = () => {
    if (!projectName) return
    if (!text) {
      setError('文字内容为空')
      return
    }
    setError(null)

    if (subtype === 'speech') {
      if (!voiceId) {
        setError('请先选择音色')
        return
      }
      // persist voiceLibraryId so findRelated can match later
      patchNode<TextNode>(node.id, { voiceLibraryId: voiceId })
      for (let i = 0; i < count; i++) {
        runSpeechGeneration(node, voiceId, node.paramOverrides ?? null)
      }
      close()
      return
    }

    if (subtype === 'voice_desc') {
      const name = voiceName.trim()
      if (!name) {
        setError('请输入音色名称')
        return
      }
      if (text.length < VOICE_DESC_MIN) {
        setError(
          `音色描述至少 ${VOICE_DESC_MIN} 个字符（当前 ${text.length}），ElevenLabs 要求详细描述音色特征`,
        )
        return
      }
      runVoiceDesign(node, name)
      close()
      return
    }

    if (isMusic) {
      // persist chosen overrides so reopening the dialog keeps the user's choice
      patchNode<TextNode>(node.id, {
        paramOverrides: {
          ...(node.paramOverrides ?? {}),
          lengthMs,
          forceInstrumental,
        },
      })
      const updated = useCanvasStore
        .getState()
        .nodes.find((x) => x.id === node.id) as TextNode
      runMusicGenerationFromText(updated, { lengthMs, forceInstrumental })
      close()
      return
    }

    if (isSfx) {
      if (text.length > SFX_PROMPT_MAX) {
        setError(`描述超长：${text.length}/${SFX_PROMPT_MAX}`)
        return
      }
      const durationSeconds = sfxAuto ? null : sfxDuration
      patchNode<TextNode>(node.id, {
        paramOverrides: {
          ...(node.paramOverrides ?? {}),
          durationSeconds,
          promptInfluence: sfxPromptInfluence,
          loop: sfxLoop,
        },
      })
      const updated = useCanvasStore
        .getState()
        .nodes.find((x) => x.id === node.id) as TextNode
      for (let i = 0; i < count; i++) {
        runSfxGeneration(updated, {
          durationSeconds,
          promptInfluence: sfxPromptInfluence,
          loop: sfxLoop,
        })
      }
      close()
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
            className="p-1 rounded hover:bg-gray-100 text-gray-500"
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
              {text || <span className="text-gray-300 italic">（空）</span>}
            </div>
          </div>

          {!generatable && (
            <div className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              该类型暂不支持生成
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
            <>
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
              <div
                className={`text-xs ${
                  text.length < VOICE_DESC_MIN
                    ? 'text-amber-600'
                    : 'text-gray-400'
                }`}
              >
                音色描述长度：{text.length} / 至少 {VOICE_DESC_MIN}
                {text.length < VOICE_DESC_MIN &&
                  '（ElevenLabs 要求描述音色特征，例：性别、年龄、音色质感、语速、情绪等）'}
              </div>
            </>
          )}

          {isMusic && (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-gray-500">时长</label>
                  <span className="text-xs text-gray-600 tabular-nums">
                    {(lengthMs / 1000).toFixed(0)} 秒
                  </span>
                </div>
                <input
                  type="range"
                  min={MIN_MUSIC_LENGTH_MS}
                  max={MAX_MUSIC_LENGTH_MS}
                  step={1000}
                  value={lengthMs}
                  onChange={(e) => setLengthMs(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>
              {subtype === 'music_desc' && (
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceInstrumental}
                    onChange={(e) => setForceInstrumental(e.target.checked)}
                    className="accent-blue-500"
                  />
                  纯音乐（不生成人声）
                </label>
              )}
              {subtype === 'music_lyrics' && (
                <div className="text-xs text-gray-500">
                  歌词将以单段 composition plan 注入
                </div>
              )}
            </div>
          )}

          {isSfx && (
            <div className="space-y-3">
              <div
                className={`text-xs flex justify-end tabular-nums ${sfxOver ? 'text-red-500' : 'text-gray-400'}`}
              >
                {text.length}/{SFX_PROMPT_MAX}
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-gray-500">时长</label>
                  <label className="text-xs text-gray-500 inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sfxAuto}
                      onChange={(e) => setSfxAuto(e.target.checked)}
                      className="accent-blue-500"
                    />
                    自动
                  </label>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={MIN_SFX_DURATION_S}
                    max={MAX_SFX_DURATION_S}
                    step={0.5}
                    value={sfxDuration}
                    disabled={sfxAuto}
                    onChange={(e) => setSfxDuration(Number(e.target.value))}
                    className="flex-1 accent-blue-500 disabled:opacity-50"
                  />
                  <span className="text-xs text-gray-600 tabular-nums w-14 text-right">
                    {sfxAuto ? '自动' : `${sfxDuration.toFixed(1)} 秒`}
                  </span>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-gray-500">
                    prompt 影响度
                  </label>
                  <span className="text-xs text-gray-600 tabular-nums">
                    {sfxPromptInfluence.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={sfxPromptInfluence}
                  onChange={(e) =>
                    setSfxPromptInfluence(Number(e.target.value))
                  }
                  className="w-full accent-blue-500"
                />
                <div className="text-[10px] text-gray-400 mt-1">
                  越低更具创造性，越高更贴近描述（默认 0.3）
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sfxLoop}
                  onChange={(e) => setSfxLoop(e.target.checked)}
                  className="accent-blue-500"
                />
                可循环（loop）
              </label>
            </div>
          )}

          {(subtype === 'speech' || isSfx) && (
            <div>
              <label className="text-xs text-gray-500 mb-1 block">
                生成次数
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
                  每次生成都会新建一个占位卡片，参数相同但结果略有差异
                </div>
              )}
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
            className="px-4 py-2 text-sm rounded-lg text-gray-600 hover:bg-gray-100"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={!generatable}
            className="px-4 py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 inline-flex items-center gap-1.5"
          >
            <Sparkles size={14} />
            {(subtype === 'speech' || isSfx) && count > 1
              ? `生成 ${count} 条`
              : '生成'}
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
