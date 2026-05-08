import { api } from './client'

export interface EditResult {
  filename: string
  url: string
  durationMs?: number
}

export interface EditVolumeReq {
  projectName: string
  filename: string
  gainDb: number
}

export const editVolume = (req: EditVolumeReq, signal?: AbortSignal) =>
  api<EditResult>('/api/edit/volume', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

export interface EditTrimReq {
  projectName: string
  filename: string
  startMs: number
  endMs?: number | null
}

export const editTrim = (req: EditTrimReq, signal?: AbortSignal) =>
  api<EditResult>('/api/edit/trim', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

export interface EditClipReq {
  projectName: string
  filename: string
  startMs?: number
  endMs?: number | null
  gainDb?: number
}

export const editClip = (req: EditClipReq, signal?: AbortSignal) =>
  api<EditResult>('/api/edit/clip', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })

export interface EditConcatReq {
  projectName: string
  filenames: string[]
  gapMs?: number
}

export const editConcat = (req: EditConcatReq, signal?: AbortSignal) =>
  api<EditResult>('/api/edit/concat', {
    method: 'POST',
    body: JSON.stringify(req),
    signal,
  })
