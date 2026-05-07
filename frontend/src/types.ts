export type NodeStatus = 'idle' | 'pending' | 'ready' | 'failed'
export type TextSubtype =
  | 'speech'
  | 'sfx_desc'
  | 'voice_desc'
  | 'music_desc'
  | 'music_lyrics'
export type AudioSubtype = 'voice' | 'music' | 'sfx'
export type VoiceOrigin = 'preset' | 'cloned' | 'designed'

export interface VoiceParams {
  modelId: string
  stability: number
  similarityBoost: number
  style: number
  speakerBoost: boolean
}

export interface AudioSource {
  textContent: string
  voiceLibraryId: string
  finalParams: VoiceParams
}

export interface BaseNode {
  id: string
  x: number
  y: number
  w?: number | null
  h?: number | null
}

export interface TextNode extends BaseNode {
  kind: 'text'
  subtype: TextSubtype
  text: string
  paramOverrides?: Partial<VoiceParams> | null
  voiceLibraryId?: string | null
  status?: NodeStatus | null
  exportName?: string | null
  collapsed?: boolean | null
}

export interface VoiceCardNode extends BaseNode {
  kind: 'voice_card'
  voiceLibraryId: string
}

export interface AudioNode extends BaseNode {
  kind: 'audio'
  subtype: AudioSubtype
  filename?: string | null
  source?: AudioSource | null
  status?: NodeStatus | null
  exportName?: string | null
  collapsed?: boolean | null
}

export type CanvasNode = TextNode | VoiceCardNode | AudioNode

export interface Viewport {
  x: number
  y: number
  scale: number
}

export interface CanvasDoc {
  version: 1
  viewport: Viewport
  nodes: CanvasNode[]
}

export interface VoiceLibraryEntry {
  id: string
  elevenVoiceId: string
  name: string
  origin: VoiceOrigin
  params: VoiceParams
  previewSha?: string | null
  createdAt: string
}

export interface ProjectInfo {
  name: string
  updatedAt: number
}

export const EMPTY_CANVAS: CanvasDoc = {
  version: 1,
  viewport: { x: 0, y: 0, scale: 1 },
  nodes: [],
}

export const DEFAULT_VOICE_PARAMS: VoiceParams = {
  modelId: 'eleven_multilingual_v2',
  stability: 0.5,
  similarityBoost: 0.75,
  style: 0,
  speakerBoost: true,
}
