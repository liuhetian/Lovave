import { create } from 'zustand'
import type { VoiceLibraryEntry } from '../types'
import { listVoices } from '../api/library'

interface LibraryState {
  voices: VoiceLibraryEntry[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  setVoices: (voices: VoiceLibraryEntry[]) => void
}

export const useLibraryStore = create<LibraryState>((set) => ({
  voices: [],
  loading: false,
  error: null,
  refresh: async () => {
    set({ loading: true, error: null })
    try {
      const voices = await listVoices()
      set({ voices, loading: false })
    } catch (e) {
      set({ loading: false, error: String(e) })
    }
  },
  setVoices: (voices) => set({ voices }),
}))
