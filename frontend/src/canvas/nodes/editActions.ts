import { editClip, editConcat } from '../../api/edit'
import { useCanvasStore } from '../../store/canvasStore'
import { toast } from '../../store/toastStore'
import type { AudioNode, AudioSubtype } from '../../types'
import { newId } from '../../utils/id'
import { findFreeAudioSlot } from '../../utils/layout'

interface PlaceOptions {
  // copy source / musicSource / sfxSource / parentTextId from this node
  // (used for volume/trim — derived audio shares the same generation metadata)
  inheritFrom?: AudioNode
  subtype?: AudioSubtype
}

function placeNewAudio(
  anchor: { x: number; y: number },
  filename: string,
  exportName: string,
  opts: PlaceOptions = {},
): AudioNode {
  const { nodes, upsertNode } = useCanvasStore.getState()
  const slot = findFreeAudioSlot(anchor, nodes)
  const inherit = opts.inheritFrom
  const node: AudioNode = {
    id: newId('audio'),
    kind: 'audio',
    subtype: opts.subtype ?? inherit?.subtype ?? 'voice',
    x: slot.x,
    y: slot.y,
    filename,
    status: 'ready',
    exportName,
    collapsed: true,
    source: inherit?.source ?? null,
    musicSource: inherit?.musicSource ?? null,
    sfxSource: inherit?.sfxSource ?? null,
    parentTextId: inherit?.parentTextId ?? null,
  }
  upsertNode(node)
  return node
}

export async function runClipEdit(
  source: AudioNode,
  opts: { startMs: number; endMs: number; gainDb: number; durationMs: number },
): Promise<void> {
  const { projectName } = useCanvasStore.getState()
  if (!projectName || !source.filename) return

  const trimChanged =
    opts.startMs > 0 || opts.endMs < opts.durationMs
  const gainChanged = Math.abs(opts.gainDb) >= 0.05
  if (!trimChanged && !gainChanged) {
    toast.info('未做修改')
    return
  }
  if (opts.endMs <= opts.startMs) {
    toast.error('结束时间必须大于开始时间')
    return
  }

  try {
    const res = await editClip({
      projectName,
      filename: source.filename,
      startMs: Math.round(opts.startMs),
      endMs: Math.round(opts.endMs),
      gainDb: opts.gainDb,
    })
    const tags: string[] = []
    if (trimChanged) {
      tags.push(
        `${(opts.startMs / 1000).toFixed(1)}-${(opts.endMs / 1000).toFixed(1)}s`,
      )
    }
    if (gainChanged) {
      const sign = opts.gainDb >= 0 ? '+' : ''
      tags.push(`${sign}${opts.gainDb.toFixed(1)}dB`)
    }
    const tag = tags.join(' ')
    const baseName = source.exportName?.trim() || '编辑'
    placeNewAudio(source, res.filename, `${baseName} ${tag}`, {
      inheritFrom: source,
    })
    toast.success(`编辑完成 (${tag})`)
  } catch (e) {
    toast.error(`编辑失败：${String(e)}`)
  }
}

export async function runConcatEdit(
  sources: AudioNode[],
  gapMs = 0,
): Promise<void> {
  const { projectName } = useCanvasStore.getState()
  if (!projectName || sources.length < 2) return
  const filenames = sources
    .map((n) => n.filename)
    .filter((f): f is string => !!f)
  if (filenames.length < 2) {
    toast.error('至少需要两个已生成的音频')
    return
  }
  try {
    const res = await editConcat({ projectName, filenames, gapMs })
    // anchor: just below the first source, in a free slot near it
    const anchor = sources[0]
    const subtype = sources.every((s) => s.subtype === sources[0].subtype)
      ? sources[0].subtype
      : 'voice'
    // concat mixes multiple sources — don't inherit any one's metadata.
    placeNewAudio(anchor, res.filename, `拼接 (${sources.length} 段)`, {
      subtype,
    })
    toast.success(`已拼接 ${sources.length} 段`)
  } catch (e) {
    toast.error(`拼接失败：${String(e)}`)
  }
}
