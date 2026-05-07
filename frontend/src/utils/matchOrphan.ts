import type { CanvasNode, VoiceParams } from '../types'

const EPS = 1e-6

const eqParams = (a: VoiceParams, b: VoiceParams): boolean =>
  a.modelId === b.modelId &&
  a.speakerBoost === b.speakerBoost &&
  Math.abs(a.stability - b.stability) < EPS &&
  Math.abs(a.similarityBoost - b.similarityBoost) < EPS &&
  Math.abs(a.style - b.style) < EPS

export interface VoiceCardParams {
  params: VoiceParams
}

const buildFinal = (
  base: VoiceParams,
  overrides?: Partial<VoiceParams> | null,
): VoiceParams => ({
  ...base,
  ...(overrides
    ? Object.fromEntries(
        Object.entries(overrides).filter(([, v]) => v !== null && v !== undefined),
      )
    : {}),
})

const DEFAULT_MUSIC_LENGTH_MS = 30000

const musicTextMatchesAudio = (
  text: CanvasNode & { kind: 'text' },
  src: NonNullable<(CanvasNode & { kind: 'audio' })['musicSource']>,
): boolean => {
  if (text.subtype !== 'music_desc' && text.subtype !== 'music_lyrics') {
    return false
  }
  const overrides = text.paramOverrides ?? {}
  const lengthMs = overrides.lengthMs ?? DEFAULT_MUSIC_LENGTH_MS
  const forceInstrumental =
    overrides.forceInstrumental ?? text.subtype === 'music_desc'
  return (
    (src.prompt ?? '') === text.text &&
    (src.lengthMs ?? 0) === lengthMs &&
    src.forceInstrumental === forceInstrumental
  )
}

/**
 * Given a selected node, return the set of node ids that are matched as
 * its parent / children via content snapshot equivalence.
 */
export function findRelated(
  selected: CanvasNode,
  allNodes: CanvasNode[],
  voicesById: Map<string, VoiceCardParams>,
): Set<string> {
  const out = new Set<string>()

  if (selected.kind === 'text' && selected.subtype === 'speech') {
    const voiceId = selected.voiceLibraryId ?? ''
    if (!voiceId) return out
    const card = voicesById.get(voiceId)
    if (!card) return out
    const expected = buildFinal(card.params, selected.paramOverrides)
    for (const n of allNodes) {
      if (n.kind !== 'audio' || !n.source) continue
      if (n.source.voiceLibraryId !== voiceId) continue
      if (n.source.textContent !== selected.text) continue
      if (eqParams(n.source.finalParams, expected)) out.add(n.id)
    }
    return out
  }

  if (
    selected.kind === 'text' &&
    (selected.subtype === 'music_desc' || selected.subtype === 'music_lyrics')
  ) {
    for (const n of allNodes) {
      if (n.kind !== 'audio' || !n.musicSource) continue
      if (musicTextMatchesAudio(selected, n.musicSource)) out.add(n.id)
    }
    return out
  }

  if (selected.kind === 'audio') {
    if (selected.source) {
      const src = selected.source
      const card = voicesById.get(src.voiceLibraryId)
      if (card) {
        for (const n of allNodes) {
          if (n.kind !== 'text' || n.subtype !== 'speech') continue
          if (n.voiceLibraryId !== src.voiceLibraryId) continue
          if (n.text !== src.textContent) continue
          const expected = buildFinal(card.params, n.paramOverrides)
          if (eqParams(expected, src.finalParams)) out.add(n.id)
        }
      }
    }
    if (selected.musicSource) {
      const src = selected.musicSource
      for (const n of allNodes) {
        if (n.kind !== 'text') continue
        if (musicTextMatchesAudio(n, src)) out.add(n.id)
      }
    }
    if (selected.stemSource) {
      const parentName = selected.stemSource.parentFilename
      for (const n of allNodes) {
        if (n.kind === 'audio' && n.id !== selected.id && n.filename === parentName) {
          out.add(n.id)
        }
      }
    }
    if (selected.filename) {
      for (const n of allNodes) {
        if (n.kind === 'audio' && n.id !== selected.id) {
          if (n.stemSource?.parentFilename === selected.filename) out.add(n.id)
        }
      }
    }
    return out
  }

  return out
}
