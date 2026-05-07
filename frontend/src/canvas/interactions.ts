import type { CanvasNode } from '../types'
import type { MarqueeBox } from '../store/uiStore'

export const DRAG_THRESHOLD = 5
export const GRID = 32

export const snapVal = (v: number, snap: boolean) =>
  snap ? Math.round(v / GRID) * GRID : v

export const nodeIntersectsMarquee = (
  m: MarqueeBox,
  n: CanvasNode,
  defaultW = 220,
  defaultH = 60,
) => {
  const minX = Math.min(m.x0, m.x1)
  const maxX = Math.max(m.x0, m.x1)
  const minY = Math.min(m.y0, m.y1)
  const maxY = Math.max(m.y0, m.y1)
  const w = n.w ?? defaultW
  const h = n.h ?? defaultH
  return n.x + w >= minX && n.x <= maxX && n.y + h >= minY && n.y <= maxY
}
