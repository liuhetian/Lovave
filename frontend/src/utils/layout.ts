import type { AudioNode, CanvasNode, TextNode } from '../types'
import { findParentTextId, type VoiceCardParams } from './matchOrphan'

const AUDIO_X_OFFSET = 320
const AUDIO_X_STEP = 240 // horizontal spacing between sibling audios under one text
const COL_TOLERANCE = 12
const Y_STEP = 70
const Y_COLLISION = 60
const STEM_X_STEP = 220
const STEM_Y_OFFSET = 90

const CANVAS_LEFT_MARGIN = 64
const CANVAS_TOP_MARGIN = 64
const GROUP_GAP_Y = 40
const ORPHAN_GAP_Y = 80

export function findFreeAudioSlot(
  source: { x: number; y: number },
  nodes: CanvasNode[],
): { x: number; y: number } {
  const tx = source.x + AUDIO_X_OFFSET
  const usedYs = nodes
    .filter((n) => n.kind === 'audio' && Math.abs(n.x - tx) < COL_TOLERANCE)
    .map((n) => n.y)
  let y = source.y
  while (usedYs.some((uy) => Math.abs(uy - y) < Y_COLLISION)) {
    y += Y_STEP
  }
  return { x: tx, y }
}

export interface NodePatch {
  id: string
  x: number
  y: number
}

interface Group {
  text: TextNode
  audios: AudioNode[] // direct audio children, not stems
}

interface GroupingResult {
  groups: Map<string, Group> // keyed by text id
  stemsByParentFilename: Map<string, AudioNode[]> // stems keyed by parent audio's filename
  orphanAudios: AudioNode[] // audios with no resolvable parent text and no stemSource
}

function groupNodesByParent(
  nodes: CanvasNode[],
  voicesById: Map<string, VoiceCardParams>,
): GroupingResult {
  const groups = new Map<string, Group>()
  const stemsByParentFilename = new Map<string, AudioNode[]>()
  const orphanAudios: AudioNode[] = []

  for (const n of nodes) {
    if (n.kind === 'text') {
      groups.set(n.id, { text: n, audios: [] })
    }
  }

  for (const n of nodes) {
    if (n.kind !== 'audio') continue
    if (n.stemSource) {
      const key = n.stemSource.parentFilename
      const arr = stemsByParentFilename.get(key) ?? []
      arr.push(n)
      stemsByParentFilename.set(key, arr)
      continue
    }
    const parentId = findParentTextId(n, nodes, voicesById)
    if (parentId && groups.has(parentId)) {
      groups.get(parentId)!.audios.push(n)
    } else {
      orphanAudios.push(n)
    }
  }

  // stable in-group ordering: top-to-bottom, ties left-to-right
  const byPos = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    a.y - b.y || a.x - b.x
  for (const g of groups.values()) g.audios.sort(byPos)
  for (const arr of stemsByParentFilename.values()) arr.sort(byPos)
  orphanAudios.sort(byPos)

  return { groups, stemsByParentFilename, orphanAudios }
}

/**
 * Lay out audios + stems for a single text node, anchored at (textX, textY).
 * Audios sit in a single horizontal row at y = textY starting at
 * x = textX + AUDIO_X_OFFSET. Stems hang under their parent audio.
 * Pushes patches into `out` and returns the total vertical height consumed
 * (>= Y_STEP even when there are no children).
 */
function layoutGroupChildren(
  textX: number,
  textY: number,
  audios: AudioNode[],
  stemsByParentFilename: Map<string, AudioNode[]>,
  out: NodePatch[],
): number {
  if (audios.length === 0) return Y_STEP

  const audioX0 = textX + AUDIO_X_OFFSET
  let anyHasStems = false
  for (let i = 0; i < audios.length; i++) {
    const a = audios[i]
    const ax = audioX0 + i * AUDIO_X_STEP
    out.push({ id: a.id, x: ax, y: textY })
    if (a.filename) {
      const stems = stemsByParentFilename.get(a.filename)
      if (stems && stems.length > 0) {
        anyHasStems = true
        for (let j = 0; j < stems.length; j++) {
          out.push({
            id: stems[j].id,
            x: ax + j * STEM_X_STEP,
            y: textY + STEM_Y_OFFSET,
          })
        }
      }
    }
  }
  return anyHasStems ? STEM_Y_OFFSET + Y_STEP : Y_STEP
}

/**
 * Reorder audio + stem nodes belonging to the given text into a tidy
 * vertical column at text.x + AUDIO_X_OFFSET, starting from text.y.
 * The text node itself is not moved.
 */
export function arrangeChildrenOf(
  textId: string,
  nodes: CanvasNode[],
  voicesById: Map<string, VoiceCardParams>,
): NodePatch[] {
  const text = nodes.find((n) => n.id === textId && n.kind === 'text') as
    | TextNode
    | undefined
  if (!text) return []

  const { groups, stemsByParentFilename } = groupNodesByParent(
    nodes,
    voicesById,
  )
  const group = groups.get(textId)
  if (!group || group.audios.length === 0) return []

  const out: NodePatch[] = []
  layoutGroupChildren(
    text.x,
    text.y,
    group.audios,
    stemsByParentFilename,
    out,
  )
  return out
}

/**
 * Re-flow the entire canvas: sort text nodes by (y, x), stack each group
 * (text + audios + stems) vertically with a fixed left margin, then place
 * orphan audios below all groups.
 * voice_card nodes are left untouched.
 */
export function arrangeAll(
  nodes: CanvasNode[],
  voicesById: Map<string, VoiceCardParams>,
): NodePatch[] {
  const { groups, stemsByParentFilename, orphanAudios } = groupNodesByParent(
    nodes,
    voicesById,
  )
  const sortedTexts = [...groups.values()]
    .map((g) => g.text)
    .sort((a, b) => a.y - b.y || a.x - b.x)

  const out: NodePatch[] = []
  let cursorY = CANVAS_TOP_MARGIN
  for (const text of sortedTexts) {
    const textX = CANVAS_LEFT_MARGIN
    const textY = cursorY
    out.push({ id: text.id, x: textX, y: textY })
    const group = groups.get(text.id)!
    const used = layoutGroupChildren(
      textX,
      textY,
      group.audios,
      stemsByParentFilename,
      out,
    )
    cursorY = textY + used + GROUP_GAP_Y
  }

  if (orphanAudios.length > 0) {
    const ox0 = CANVAS_LEFT_MARGIN + AUDIO_X_OFFSET
    const oy = cursorY + ORPHAN_GAP_Y
    for (let i = 0; i < orphanAudios.length; i++) {
      const a = orphanAudios[i]
      const ax = ox0 + i * AUDIO_X_STEP
      out.push({ id: a.id, x: ax, y: oy })
      if (a.filename) {
        const stems = stemsByParentFilename.get(a.filename)
        if (stems && stems.length > 0) {
          for (let j = 0; j < stems.length; j++) {
            out.push({
              id: stems[j].id,
              x: ax + j * STEM_X_STEP,
              y: oy + STEM_Y_OFFSET,
            })
          }
        }
      }
    }
  }

  return out
}
