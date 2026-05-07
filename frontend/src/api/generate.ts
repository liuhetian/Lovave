import { api } from './client'
import type { AudioSource, VoiceLibraryEntry, VoiceParams } from '../types'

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

export const generateSpeech = (req: GenerateSpeechReq) =>
  api<SpeechResult>('/api/generate/speech', {
    method: 'POST',
    body: JSON.stringify(req),
  })

export interface VoiceDesignReq {
  description: string
  name: string
  sampleText?: string | null
}

export const voiceDesign = (req: VoiceDesignReq) =>
  api<VoiceLibraryEntry>('/api/generate/voice-design', {
    method: 'POST',
    body: JSON.stringify(req),
  })
