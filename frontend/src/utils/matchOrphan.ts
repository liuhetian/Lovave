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

/**
 * Find the source text node id for an audio node.
 * - music/sfx: returns audio.parentTextId (id-based)
 * - voice (speech): content-based match against any text node with same voice + text + final params
 * - stem: returns null (stem's parent is another audio, not a text)
 *
 * Returns null if no matching text node exists in allNodes.
 */
export function findParentTextId(
  audio: CanvasNode & { kind: 'audio' },
  allNodes: CanvasNode[],
  voicesById: Map<string, VoiceCardParams>,
): string | null {
  if (audio.stemSource) return null
  if (audio.parentTextId) {
    return allNodes.some((n) => n.id === audio.parentTextId && n.kind === 'text')
      ? audio.parentTextId
      : null
  }
  if (audio.source) {
    const src = audio.source
    const card = voicesById.get(src.voiceLibraryId)
    if (!card) return null
    for (const n of allNodes) {
      if (n.kind !== 'text' || n.subtype !== 'speech') continue
      if (n.voiceLibraryId !== src.voiceLibraryId) continue
      if (n.text !== src.textContent) continue
      const expected = buildFinal(card.params, n.paramOverrides)
      if (eqParams(expected, src.finalParams)) return n.id
    }
  }
  return null
}

/**
 * Given a selected node, return the set of node ids that are matched as
 * its parent / children.
 *
 * - Speech (voice): content-based match — same voice + same text + same final params
 * - Music / SFX: id-based match — audio.parentTextId points to the source text
 * - Stems: id-like match via parentFilename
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
    (selected.subtype === 'music_desc' ||
      selected.subtype === 'music_lyrics' ||
      selected.subtype === 'sfx_desc')
  ) {
    for (const n of allNodes) {
      if (n.kind !== 'audio') continue
      if (n.parentTextId === selected.id) out.add(n.id)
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
    if (selected.parentTextId) {
      for (const n of allNodes) {
        if (n.kind === 'text' && n.id === selected.parentTextId) {
          out.add(n.id)
          break
        }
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
