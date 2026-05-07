import { useEffect, useState } from 'react'
import { Sparkles, X, Plus, Trash2 } from 'lucide-react'
import type { CompositionPlan, MusicSection } from '../../types'
import { useUIStore } from '../../store/uiStore'
import { runMusicFromPlan } from './musicActions'

const NEW_SECTION: MusicSection = {
  sectionName: 'verse',
  durationMs: 15000,
  lines: [],
  positiveLocalStyles: [],
  negativeLocalStyles: [],
}

export function CompositionPlanDialog() {
  const ctx = useUIStore((s) => s.compositionPlanCtx)
  if (!ctx) return null
  return <Inner key={ctx.textNodeId} />
}

function Inner() {
  const ctx = useUIStore((s) => s.compositionPlanCtx)!
  const close = useUIStore((s) => s.closeCompositionPlanDialog)
  const [plan, setPlan] = useState<CompositionPlan>(ctx.plan)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close])

  const totalSec = plan.sections.reduce((s, x) => s + x.durationMs, 0) / 1000

  const updateSection = (i: number, patch: Partial<MusicSection>) => {
    setPlan((p) => ({
      ...p,
      sections: p.sections.map((s, idx) =>
        idx === i ? { ...s, ...patch } : s,
      ),
    }))
  }

  const addSection = () => {
    setPlan((p) => ({ ...p, sections: [...p.sections, { ...NEW_SECTION }] }))
  }

  const removeSection = (i: number) => {
    setPlan((p) => ({
      ...p,
      sections: p.sections.filter((_, idx) => idx !== i),
    }))
  }

  const onSubmit = () => {
    if (plan.sections.length === 0) {
      setError('至少需要一个段落')
      return
    }
    setError(null)
    runMusicFromPlan(ctx.textNodeId, plan)
    close()
  }

  return (
    <div className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-sm flex items-center justify-center">
      <div
        className="bg-white rounded-2xl shadow-2xl w-[640px] max-w-[92vw] max-h-[88vh] flex flex-col overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div>
            <h3 className="text-base font-semibold text-gray-800">
              编辑 Composition Plan
            </h3>
            <p className="text-xs text-gray-500">
              共 {plan.sections.length} 段 · 总时长 {totalSec.toFixed(0)}s
            </p>
          </div>
          <button
            onClick={close}
            className="p-1 rounded hover:bg-gray-100 text-gray-500"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <StyleEditor
            label="全局正向风格"
            values={plan.positiveGlobalStyles}
            onChange={(v) => setPlan((p) => ({ ...p, positiveGlobalStyles: v }))}
          />
          <StyleEditor
            label="全局负向风格"
            values={plan.negativeGlobalStyles}
            onChange={(v) => setPlan((p) => ({ ...p, negativeGlobalStyles: v }))}
          />

          <div className="space-y-3">
            {plan.sections.map((s, i) => (
              <div
                key={i}
                className="rounded-lg border border-gray-200 p-3 space-y-2 bg-gray-50/40"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={s.sectionName}
                    onChange={(e) =>
                      updateSection(i, { sectionName: e.target.value })
                    }
                    className="text-sm font-medium bg-transparent border-b border-transparent focus:border-blue-400 outline-none flex-1 px-1 py-0.5"
                  />
                  <input
                    type="number"
                    value={Math.round(s.durationMs / 1000)}
                    min={3}
                    max={120}
                    onChange={(e) =>
                      updateSection(i, {
                        durationMs:
                          Math.max(3, Math.min(120, Number(e.target.value))) *
                          1000,
                      })
                    }
                    className="w-16 text-xs bg-white border border-gray-200 rounded px-2 py-1 text-right outline-none focus:border-blue-400"
                  />
                  <span className="text-[10px] text-gray-500">秒</span>
                  <button
                    onClick={() => removeSection(i)}
                    className="p-1 rounded text-gray-400 hover:bg-red-50 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <textarea
                  value={s.lines.join('\n')}
                  onChange={(e) =>
                    updateSection(i, {
                      lines: e.target.value
                        .split('\n')
                        .filter((l) => l.length > 0),
                    })
                  }
                  placeholder="歌词，每行一句（不写则为乐器段）"
                  rows={Math.max(2, Math.min(6, s.lines.length || 2))}
                  className="w-full text-xs bg-white border border-gray-200 rounded px-2 py-1.5 outline-none focus:border-blue-400 resize-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <StyleEditor
                    compact
                    label="正向风格"
                    values={s.positiveLocalStyles}
                    onChange={(v) =>
                      updateSection(i, { positiveLocalStyles: v })
                    }
                  />
                  <StyleEditor
                    compact
                    label="负向风格"
                    values={s.negativeLocalStyles}
                    onChange={(v) =>
                      updateSection(i, { negativeLocalStyles: v })
                    }
                  />
                </div>
              </div>
            ))}
            <button
              onClick={addSection}
              className="w-full py-2 rounded-lg border border-dashed border-gray-300 text-gray-500 hover:bg-gray-50 inline-flex items-center justify-center gap-1 text-xs"
            >
              <Plus size={14} />
              添加段落
            </button>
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
            onClick={onSubmit}
            className="px-4 py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 inline-flex items-center gap-1.5"
          >
            <Sparkles size={14} />
            基于此 Plan 生成音乐
          </button>
        </div>
      </div>
    </div>
  )
}

function StyleEditor({
  label,
  values,
  onChange,
  compact,
}: {
  label: string
  values: string[]
  onChange: (v: string[]) => void
  compact?: boolean
}) {
  return (
    <div className="space-y-1">
      <div className={`text-[10px] text-gray-500 ${compact ? '' : 'mb-0.5'}`}>
        {label}
      </div>
      <input
        value={values.join(', ')}
        onChange={(e) =>
          onChange(
            e.target.value
              .split(',')
              .map((s) => s.trim())
              .filter((s) => s.length > 0),
          )
        }
        placeholder="逗号分隔，如：jazz, mellow, sax"
        className="w-full text-xs bg-white border border-gray-200 rounded px-2 py-1 outline-none focus:border-blue-400"
      />
    </div>
  )
}
