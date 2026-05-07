import { useState } from 'react'
import { Mic2, ChevronDown, ChevronRight } from 'lucide-react'
import type { VoiceCardNode, VoiceOrigin, VoiceParams } from '../../types'
import { useLibraryStore } from '../../store/libraryStore'
import { updateVoiceParams } from '../../api/library'

interface Props {
  node: VoiceCardNode
}

const ORIGIN_LABEL: Record<VoiceOrigin, string> = {
  preset: '预设',
  cloned: '克隆',
  designed: '设计',
}

export function VoiceCardView({ node }: Props) {
  const voice = useLibraryStore((s) =>
    s.voices.find((v) => v.id === node.voiceLibraryId),
  )
  const setVoices = useLibraryStore((s) => s.setVoices)
  const [expanded, setExpanded] = useState(false)

  if (!voice) {
    return (
      <div className="space-y-1">
        <div className="text-[10px] uppercase text-gray-400">音色卡片</div>
        <div className="text-sm text-red-500">
          音色不在库中：{node.voiceLibraryId}
        </div>
      </div>
    )
  }

  const params = voice.params

  const update = async (patch: Partial<VoiceParams>) => {
    const next = { ...params, ...patch }
    setVoices(
      useLibraryStore
        .getState()
        .voices.map((v) =>
          v.id === voice.id ? { ...v, params: next } : v,
        ),
    )
    try {
      await updateVoiceParams(voice.id, next)
    } catch (e) {
      console.error('更新参数失败', e)
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-gray-400">
        <Mic2 size={10} /> 音色卡片 · {ORIGIN_LABEL[voice.origin]}
      </div>
      <div className="text-sm font-medium text-gray-700 truncate">
        {voice.name}
      </div>
      <div className="text-[10px] font-mono text-gray-400 truncate">
        {voice.elevenVoiceId}
      </div>

      <button
        data-no-drag
        onClick={() => setExpanded((v) => !v)}
        className="text-[11px] text-gray-500 hover:text-gray-700 inline-flex items-center gap-0.5 mt-1"
      >
        {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        参数
      </button>

      {expanded && (
        <div className="space-y-1.5 pt-1 border-t border-gray-100">
          <Slider
            label="稳定性"
            value={params.stability}
            onChange={(stability) => update({ stability })}
          />
          <Slider
            label="相似度"
            value={params.similarityBoost}
            onChange={(similarityBoost) => update({ similarityBoost })}
          />
          <Slider
            label="风格"
            value={params.style}
            onChange={(style) => update({ style })}
          />
          <label
            data-no-drag
            className="flex items-center gap-2 text-[11px] text-gray-600 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={params.speakerBoost}
              onChange={(e) => update({ speakerBoost: e.target.checked })}
            />
            说话人增强
          </label>
          <input
            data-no-drag
            type="text"
            value={params.modelId}
            onChange={(e) => update({ modelId: e.target.value })}
            className="w-full text-[11px] font-mono bg-gray-50 border border-gray-200 rounded px-1.5 py-0.5 outline-none focus:border-blue-400"
          />
        </div>
      )}
    </div>
  )
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (v: number) => void
}) {
  return (
    <div>
      <div className="flex justify-between text-[10px] text-gray-500">
        <span>{label}</span>
        <span className="font-mono">{value.toFixed(2)}</span>
      </div>
      <input
        data-no-drag
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full"
      />
    </div>
  )
}
