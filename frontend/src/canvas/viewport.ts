export interface Transform {
  x: number
  y: number
  scale: number
}

export const screenToWorld = (t: Transform, sx: number, sy: number) => ({
  x: (sx - t.x) / t.scale,
  y: (sy - t.y) / t.scale,
})

export const worldToScreen = (t: Transform, wx: number, wy: number) => ({
  x: wx * t.scale + t.x,
  y: wy * t.scale + t.y,
})

export const applyZoom = (
  t: Transform,
  anchorX: number,
  anchorY: number,
  scaleAdjust: number,
  min = 0.2,
  max = 3,
): Transform => {
  const newScale = Math.min(max, Math.max(min, t.scale * Math.exp(scaleAdjust)))
  if (newScale === t.scale) return t
  const ratio = 1 - newScale / t.scale
  return {
    x: t.x + (anchorX - t.x) * ratio,
    y: t.y + (anchorY - t.y) * ratio,
    scale: newScale,
  }
}
