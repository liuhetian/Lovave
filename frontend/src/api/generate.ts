import { ApiError, api } from './client'
import type {
  AudioSource,
  CompositionPlan,
  MusicSource,
  SfxSource,
  StemSource,
  VoiceLibraryEntry,
  VoiceParams,
} from '../types'

export interface SpeechResult {
  filename: string
  url: string
  source: AudioSource
}

export interface GenerateSpeechReq {
  projectName: string
  text: string
  voiceLibraryId: string
  paramOverrides?: Partial<VoiceParams> | null
}

export const generateSpeech = (req: GenerateSpeechReq, signal?: AbortSignal) =>
  api<SpeechResult>('/api/generate/speech', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

export interface VoiceDesignReq {
  description: string
  name: string
  sampleText?: string | null
}

export const voiceDesign = (req: VoiceDesignReq, signal?: AbortSignal) =>
  api<VoiceLibraryEntry>('/api/generate/voice-design', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

// ---------- music ----------

export interface GenerateMusicReq {
  projectName: string
  prompt: string
  lengthMs?: number
  forceInstrumental?: boolean
  modelId?: string
}

export interface MusicResult {
  filename: string
  url: string
  musicSource: MusicSource
}

export const generateMusic = (req: GenerateMusicReq, signal?: AbortSignal) =>
  api<MusicResult>('/api/generate/music', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

export interface GenerateMusicPlanReq {
  prompt: string
  lengthMs?: number
  sourceCompositionPlan?: CompositionPlan | null
}

export const generateMusicPlan = (req: GenerateMusicPlanReq) =>
  api<CompositionPlan>('/api/generate/music-plan', {
    method: 'POST',
    body: JSON.stringify(req),
  })

export interface GenerateMusicFromPlanReq {
  projectName: string
  compositionPlan: CompositionPlan
  modelId?: string
}

export const generateMusicFromPlan = (
  req: GenerateMusicFromPlanReq,
  signal?: AbortSignal,
) =>
  api<MusicResult>('/api/generate/music-from-plan', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

// ---------- sfx ----------

export interface GenerateSfxReq {
  projectName: string
  prompt: string
  durationSeconds?: number | null
  promptInfluence?: number
  loop?: boolean
  modelId?: string
}

export interface SfxResult {
  filename: string
  url: string
  sfxSource: SfxSource
}

export const generateSfx = (req: GenerateSfxReq, signal?: AbortSignal) =>
  api<SfxResult>('/api/generate/sfx', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

export interface StemEntry {
  stem: string
  filename: string
  url: string
  stemSource: StemSource
}

export interface SeparateStemsReq {
  projectName: string
  filename: string
}

export const separateStems = (req: SeparateStemsReq, signal?: AbortSignal) =>
  api<{ stems: StemEntry[] }>('/api/generate/stems', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

// streaming variant — fetch raw, parse headers, write to MediaSource via blob URL
export interface StreamMusicResult {
  filename: string
  url: string
  blobUrl: string
}

export async function generateMusicStreamed(
  req: GenerateMusicReq,
  onProgress?: (loaded: number) => void,
): Promise<StreamMusicResult> {
  const res = await fetch('/api/generate/music-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new ApiError(res.status, text || res.statusText)
  }
  const filename = res.headers.get('X-Music-Filename') ?? ''
  const url = res.headers.get('X-Music-Url') ?? ''
  const reader = res.body?.getReader()
  if (!reader) throw new Error('stream not readable')
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (value) {
      chunks.push(value)
      total += value.byteLength
      onProgress?.(total)
    }
  }
  const blob = new Blob(chunks as BlobPart[], { type: 'audio/mpeg' })
  const blobUrl = URL.createObjectURL(blob)
  return { filename, url, blobUrl }
}
