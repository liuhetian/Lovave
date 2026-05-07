import { api } from './client'
import type { VoiceLibraryEntry, VoiceParams } from '../types'

export const listVoices = () => api<VoiceLibraryEntry[]>('/api/library/voices')

export const updateVoiceParams = (id: string, params: VoiceParams) =>
  api<VoiceLibraryEntry>(`/api/library/voices/${encodeURIComponent(id)}/params`, {
    method: 'PUT',
    body: JSON.stringify(params),
  })

export const deleteVoice = (id: string) =>
  api<void>(`/api/library/voices/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })

export const syncPresets = () =>
  api<{ added: number; total: number }>('/api/library/presets/sync', {
    method: 'POST',
  })

export const cloneVoice = (name: string, file: File) => {
  const fd = new FormData()
  fd.append('name', name)
  fd.append('file', file)
  return api<VoiceLibraryEntry>('/api/library/clone', {
    method: 'POST',
    body: fd,
  })
}
