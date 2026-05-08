import { useEffect, useRef, useState } from 'react'
import { Plus, Minus, Play, Pause, Check, X } from 'lucide-react'
import type { AudioNode } from '../../types'
import { runClipEdit } from './editActions'

interface Props {
  node: AudioNode
  url: string
  onClose: () => void
}

const PEAKS_N = 70
const fmtSec = (ms: number) => `${(ms / 1000).toFixed(2)}s`

export function AudioEditPanel({ node, url, onClose }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const wfRef = useRef<HTMLDivElement | null>(null)

  const [duration, setDuration] = useState(0) // ms
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(0)
  const [peaks, setPeaks] = useState<number[]>([])
  const [gain, setGain] = useState(0)
  const [busy, setBusy] = useState(false)
  const [playing, setPlaying] = useState(false)

  // live gain preview via Web Audio
  const ctxRef = useRef<AudioContext | null>(null)
  const gainRef = useRef<GainNode | null>(null)
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null)

  useEffect(() => {
    return () => {
      sourceRef.current?.disconnect()
      gainRef.current?.disconnect()
      void ctxRef.current?.close().catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (gainRef.current) {
      gainRef.current.gain.value = Math.pow(10, gain / 20)
    }
  }, [gain])

  // decode buffer once for both duration + peaks (single fetch)
  useEffect(() => {
    let cancelled = false
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    const decoder = new Ctx()
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((buf) => decoder.decodeAudioData(buf))
      .then((ab) => {
        if (cancelled) return
        const dur = Math.max(0, Math.round(ab.duration * 1000))
        setDuration(dur)
        setStart(0)
        setEnd(dur)
        const ch = ab.getChannelData(0)
        const block = Math.max(1, Math.floor(ch.length / PEAKS_N))
        const arr = new Array(PEAKS_N).fill(0)
        for (let i = 0; i < PEAKS_N; i++) {
          const s0 = i * block
          const s1 = Math.min(ch.length, s0 + block)
          let max = 0
          for (let j = s0; j < s1; j++) {
            const v = Math.abs(ch[j])
            if (v > max) max = v
          }
          arr[i] = max
        }
        const peak = Math.max(...arr, 0.001)
        setPeaks(arr.map((v) => v / peak))
      })
      .catch(() => {})
      .finally(() => {
        void decoder.close().catch(() => {})
      })
    return () => {
      cancelled = true
    }
  }, [url])

  // ensure media playback graph (for gain preview)
  const ensureGraph = () => {
    const a = audioRef.current
    if (!a) return
    if (!ctxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      const ctx = new Ctx()
      const src = ctx.createMediaElementSource(a)
      const gn = ctx.createGain()
      src.connect(gn).connect(ctx.destination)
      ctxRef.current = ctx
      gainRef.current = gn
      sourceRef.current = src
      gn.gain.value = Math.pow(10, gain / 20)
    }
  }

  // confine playback to [start, end]
  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    const onTime = () => {
      if (a.currentTime * 1000 >= end) {
        a.pause()
        a.currentTime = start / 1000
      }
    }
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onEnd = () => setPlaying(false)
    a.addEventListener('timeupdate', onTime)
    a.addEventListener('play', onPlay)
    a.addEventListener('pause', onPause)
    a.addEventListener('ended', onEnd)
    return () => {
      a.removeEventListener('timeupdate', onTime)
      a.removeEventListener('play', onPlay)
      a.removeEventListener('pause', onPause)
      a.removeEventListener('ended', onEnd)
    }
  }, [start, end])

  const togglePlay = () => {
    const a = audioRef.current
    if (!a) return
    ensureGraph()
    void ctxRef.current?.resume().catch(() => {})
    if (a.paused) {
      if (a.currentTime * 1000 < start || a.currentTime * 1000 >= end) {
        a.currentTime = start / 1000
      }
      void a.play().catch(() => {})
    } else {
      a.pause()
    }
  }

  const beginHandleDrag =
    (which: 'start' | 'end') => (e: React.MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
      const wf = wfRef.current
      if (!wf || duration === 0) return
      const rect = wf.getBoundingClientRect()
      const onMove = (m: MouseEvent) => {
        const pct = Math.max(0, Math.min(1, (m.clientX - rect.left) / rect.width))
        const v = Math.round(pct * duration)
        if (which === 'start') {
          setStart((s) => {
            void s
            return Math.min(v, Math.max(0, end - 100))
          })
        } else {
          setEnd((e2) => {
            void e2
            return Math.max(v, Math.min(duration, start + 100))
          })
        }
      }
      const onUp = () => {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
      }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    }

  const apply = async () => {
    setBusy(true)
    try {
      await runClipEdit(node, {
        startMs: start,
        endMs: end,
        gainDb: gain,
        durationMs: duration,
      })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const startPct = duration > 0 ? (start / duration) * 100 : 0
  const endPct = duration > 0 ? (end / duration) * 100 : 100

  return (
    <div
      data-no-drag
      className="mt-1 p-2 rounded-md bg-blue-50/60 border border-blue-100 text-[11px] text-gray-700"
    >
      <audio ref={audioRef} src={url} preload="metadata" className="hidden" />

      <div className="flex items-stretch gap-2">
        {/* waveform with handles */}
        <div className="flex-1 min-w-0">
          <div
            ref={wfRef}
            className="relative h-12 select-none cursor-default"
          >
            {/* bars */}
            <div className="absolute inset-0 flex items-center gap-px">
              {peaks.map((v, i) => {
                const t = ((i + 0.5) / peaks.length) * duration
                const inSel = t >= start && t <= end
                return (
                  <div
                    key={i}
                    className={`flex-1 ${
                      inSel ? 'bg-blue-500' : 'bg-gray-300'
                    }`}
                    style={{ height: `${Math.max(8, v * 100)}%` }}
                  />
                )
              })}
            </div>
            {/* dimmed overlays for discarded regions */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-blue-50/60 pointer-events-none"
              style={{ width: `${startPct}%` }}
            />
            <div
              className="absolute top-0 bottom-0 right-0 bg-blue-50/60 pointer-events-none"
              style={{ width: `${100 - endPct}%` }}
            />
            {/* start handle */}
            <div
              onMouseDown={beginHandleDrag('start')}
              className="absolute top-0 bottom-0 w-3 -ml-1.5 cursor-ew-resize"
              style={{ left: `${startPct}%` }}
            >
              <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-blue-600" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-3 bg-blue-600 rounded-sm" />
            </div>
            {/* end handle */}
            <div
              onMouseDown={beginHandleDrag('end')}
              className="absolute top-0 bottom-0 w-3 -ml-1.5 cursor-ew-resize"
              style={{ left: `${endPct}%` }}
            >
              <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-blue-600" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-3 bg-blue-600 rounded-sm" />
            </div>
          </div>
          {/* time labels */}
          <div className="flex justify-between text-[10px] text-gray-500 tabular-nums mt-1">
            <span>{fmtSec(start)}</span>
            <span>{fmtSec(end - start)} / {fmtSec(duration)}</span>
            <span>{fmtSec(end)}</span>
          </div>
        </div>

        {/* volume +/- column */}
        <div className="flex flex-col items-center justify-between w-9 shrink-0">
          <button
            onClick={() => setGain((g) => Math.min(12, +(g + 1).toFixed(1)))}
            className="w-6 h-5 rounded border border-blue-200 hover:bg-blue-100 inline-flex items-center justify-center text-blue-600"
            title="音量 +1dB"
          >
            <Plus size={11} />
          </button>
          <span className="tabular-nums text-[10px] text-gray-700 leading-tight text-center">
            {gain >= 0 ? '+' : ''}
            {gain.toFixed(0)}
            <br />
            <span className="text-gray-400">dB</span>
          </span>
          <button
            onClick={() => setGain((g) => Math.max(-12, +(g - 1).toFixed(1)))}
            className="w-6 h-5 rounded border border-blue-200 hover:bg-blue-100 inline-flex items-center justify-center text-blue-600"
            title="音量 -1dB"
          >
            <Minus size={11} />
          </button>
        </div>
      </div>

      {/* footer */}
      <div className="flex items-center justify-between gap-1 mt-1.5">
        <button
          onClick={togglePlay}
          className="px-2 py-0.5 rounded text-blue-600 hover:bg-blue-100 inline-flex items-center gap-1"
          title="试听选区"
        >
          {playing ? <Pause size={11} /> : <Play size={11} />}
          试听
        </button>
        <div className="flex items-center gap-1">
          <button
            onClick={onClose}
            disabled={busy}
            className="px-2 py-0.5 rounded text-gray-500 hover:bg-gray-100 inline-flex items-center gap-1"
          >
            <X size={11} />
            取消
          </button>
          <button
            onClick={apply}
            disabled={busy || end <= start}
            className="px-2 py-0.5 rounded bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white inline-flex items-center gap-1"
          >
            <Check size={11} />
            应用
          </button>
        </div>
      </div>
    </div>
  )
}
