import { useCallback, useRef, useState } from 'react'
import { RefreshCw, Mic2, X } from 'lucide-react'
import { useLibraryStore } from '../store/libraryStore'
import { useUIStore } from '../store/uiStore'
import { cloneVoice, syncPresets } from '../api/library'
import { useFileDrop } from '../hooks/useFileDrop'
import type { VoiceLibraryEntry, VoiceOrigin } from '../types'

const ORIGIN_LABEL: Record<VoiceOrigin, string> = {
  preset: '预设',
  cloned: '克隆',
  designed: '设计',
}

const ORIGIN_ORDER: VoiceOrigin[] = ['preset', 'cloned', 'designed']

export function LibraryPanel() {
  const open = useUIStore((s) => s.libraryOpen)
  const setOpen = useUIStore((s) => s.setLibraryOpen)
  const voices = useLibraryStore((s) => s.voices)
  const refresh = useLibraryStore((s) => s.refresh)
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState<string | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  const handleClone = useCallback(async (files: File[]) => {
    for (const f of files) {
      const fallback = f.name.replace(/\.\w+$/, '')
      const name = window.prompt(
        `为 “${f.name}” 输入音色名称：`,
        fallback,
      )
      if (!name) continue
      try {
        await cloneVoice(name, f)
        await useLibraryStore.getState().refresh()
      } catch (e) {
        alert(`克隆失败：${String(e)}`)
      }
    }
  }, [])
  useFileDrop(panelRef, handleClone)

  if (!open) return null

  const handleSync = async () => {
    setSyncing(true)
    setSyncMsg(null)
    try {
      const r = await syncPresets()
      setSyncMsg(`新增 ${r.added} 条（共 ${r.total}）`)
      await refresh()
    } catch (e) {
      setSyncMsg(`同步失败：${String(e).slice(0, 60)}`)
    } finally {
      setSyncing(false)
      setTimeout(() => setSyncMsg(null), 4000)
    }
  }

  const grouped: Record<VoiceOrigin, VoiceLibraryEntry[]> = {
    preset: [],
    cloned: [],
    designed: [],
  }
  for (const v of voices) grouped[v.origin].push(v)

  return (
    <div
      ref={panelRef}
      className="absolute bottom-24 left-1/2 -translate-x-1/2 z-50 w-[380px] max-h-[60vh] bg-white border border-gray-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-800 inline-flex items-center gap-1.5">
          <Mic2 size={14} /> 音色库（{voices.length}）
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="text-xs px-2 py-1 rounded-md bg-gray-100 hover:bg-gray-200 inline-flex items-center gap-1 disabled:opacity-50"
            title="从 11labs 拉取预设音色到本地库"
          >
            <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
            同步预设
          </button>
          <button
            onClick={() => setOpen(false)}
            className="p-1 rounded hover:bg-gray-100 text-gray-500"
            title="关闭"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="px-4 py-1.5 text-[11px] text-gray-500 border-b border-gray-100 bg-gray-50">
          {syncMsg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {voices.length === 0 ? (
          <div className="p-6 text-xs text-gray-400 text-center space-y-2">
            <div>音色库为空</div>
            <div>点击「同步预设」从 11labs 拉取，或拖入 mp3 创建克隆音色</div>
          </div>
        ) : (
          ORIGIN_ORDER.filter((o) => grouped[o].length > 0).map((origin) => (
            <div key={origin}>
              <div className="px-4 py-1 text-[10px] uppercase tracking-wide text-gray-400 bg-gray-50 sticky top-0">
                {ORIGIN_LABEL[origin]}（{grouped[origin].length}）
              </div>
              {grouped[origin].map((v) => (
                <VoiceRow key={v.id} v={v} />
              ))}
            </div>
          ))
        )}
      </div>

      <div className="px-4 py-2 border-t border-gray-100 text-[10px] text-gray-400">
        提示：拖音色到画布创建引用卡片，拖音频文件到此面板克隆音色
      </div>
    </div>
  )
}

function VoiceRow({ v }: { v: VoiceLibraryEntry }) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-voice-id', v.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      className="px-4 py-2 border-b border-gray-100 hover:bg-blue-50 cursor-grab active:cursor-grabbing"
      title={`拖到画布创建引用\n11labs ID：${v.elevenVoiceId}`}
    >
      <div className="text-sm text-gray-700 truncate">{v.name}</div>
      <div className="text-[10px] text-gray-400 truncate font-mono">
        {v.elevenVoiceId}
      </div>
    </div>
  )
}
