import type { CanvasNode } from '../types'

const AUDIO_X_OFFSET = 320
const COL_TOLERANCE = 12
const Y_STEP = 70
const Y_COLLISION = 60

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
