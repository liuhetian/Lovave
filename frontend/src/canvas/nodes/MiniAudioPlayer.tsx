import { useEffect, useRef, useState } from 'react'
import { Play, Pause } from 'lucide-react'

interface Props {
  url: string
  compact?: boolean
  label?: string | null
}

function fmt(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function MiniAudioPlayer({ url, compact, label }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    const onTime = () => setCurrent(a.currentTime)
    const onMeta = () => setDuration(a.duration || 0)
    const onEnd = () => setPlaying(false)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    a.addEventListener('timeupdate', onTime)
    a.addEventListener('loadedmetadata', onMeta)
    a.addEventListener('durationchange', onMeta)
    a.addEventListener('ended', onEnd)
    a.addEventListener('play', onPlay)
    a.addEventListener('pause', onPause)
    return () => {
      a.removeEventListener('timeupdate', onTime)
      a.removeEventListener('loadedmetadata', onMeta)
      a.removeEventListener('durationchange', onMeta)
      a.removeEventListener('ended', onEnd)
      a.removeEventListener('play', onPlay)
      a.removeEventListener('pause', onPause)
    }
  }, [])

  const toggle = () => {
    const a = audioRef.current
    if (!a) return
    if (a.paused) a.play().catch(() => {})
    else a.pause()
  }

  const seekFromEvent = (clientX: number, rect: DOMRect) => {
    const a = audioRef.current
    if (!a || duration === 0) return
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    a.currentTime = pct * duration
  }

  const onSeekMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    seekFromEvent(e.clientX, rect)
    const onMove = (m: MouseEvent) => seekFromEvent(m.clientX, rect)
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const pct = duration > 0 ? (current / duration) * 100 : 0

  const playBtn = (
    <button
      data-no-drag
      onClick={toggle}
      className="w-7 h-7 rounded-full bg-blue-500 hover:bg-blue-600 text-white inline-flex items-center justify-center shrink-0"
      title={playing ? '暂停' : '播放'}
    >
      {playing ? (
        <Pause size={13} fill="currentColor" />
      ) : (
        <Play size={13} fill="currentColor" className="ml-0.5" />
      )}
    </button>
  )

  const waveform = (
    <div className="flex items-end h-4 gap-[2px] shrink-0 overflow-hidden w-5">
      <div
        className={`w-1 rounded-t-sm bg-blue-400 ${playing ? 'animate-wave-1' : 'h-1'}`}
      />
      <div
        className={`w-1 rounded-t-sm bg-blue-500 ${playing ? 'animate-wave-2' : 'h-2'}`}
      />
      <div
        className={`w-1 rounded-t-sm bg-blue-600 ${playing ? 'animate-wave-3' : 'h-1.5'}`}
      />
    </div>
  )

  if (compact) {
    return (
      <div className="flex items-center gap-2.5 w-full">
        <audio ref={audioRef} src={url} preload="metadata" className="hidden" />
        {playBtn}
        {waveform}
        {label && (
          <span className="text-sm text-gray-700 truncate flex-1 ml-1">
            {label}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <audio ref={audioRef} src={url} preload="metadata" className="hidden" />
      <div className="flex items-center gap-2.5">
        {playBtn}
        {waveform}
        <span className="text-[10px] text-gray-500 tabular-nums ml-auto">
          {fmt(current)} / {fmt(duration)}
        </span>
      </div>
      <div
        data-no-drag
        onMouseDown={onSeekMouseDown}
        className="h-1.5 rounded-full bg-gray-200 cursor-pointer overflow-hidden"
      >
        <div className="h-full bg-blue-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
