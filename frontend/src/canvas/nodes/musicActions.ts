import {
  generateMusic,
  generateMusicFromPlan,
  generateSfx,
  generateSpeech,
  separateStems,
  voiceDesign,
} from '../../api/generate'
import { isAbortError } from '../../api/client'
import { useCanvasStore } from '../../store/canvasStore'
import { useTasksStore } from '../../store/tasksStore'
import { useLibraryStore } from '../../store/libraryStore'
import { toast } from '../../store/toastStore'
import type {
  AudioNode,
  AudioSubtype,
  CompositionPlan,
  TextNode,
  VoiceParams,
} from '../../types'
import { newId } from '../../utils/id'
import { findFreeAudioSlot } from '../../utils/layout'

export const DEFAULT_MUSIC_LENGTH_MS = 30000
export const MIN_MUSIC_LENGTH_MS = 10000
export const MAX_MUSIC_LENGTH_MS = 300000

// sound effects: 0 means "auto" (let the API decide), otherwise 0.5..30s.
export const DEFAULT_SFX_DURATION_S: number | null = null
export const MIN_SFX_DURATION_S = 0.5
export const MAX_SFX_DURATION_S = 30
export const DEFAULT_SFX_PROMPT_INFLUENCE = 0.3

export interface PendingAudioExtras {
  exportName?: string | null
  yOffset?: number
  xOffset?: number
  parentTextId?: string | null
}

export function createPendingAudio(
  anchor: { x: number; y: number },
  subtype: AudioSubtype,
  extras?: PendingAudioExtras,
): AudioNode {
  const { upsertNode, nodes } = useCanvasStore.getState()
  const slot = findFreeAudioSlot(anchor, nodes)
  const node: AudioNode = {
    id: newId('audio'),
    kind: 'audio',
    subtype,
    x: slot.x + (extras?.xOffset ?? 0),
    y: slot.y + (extras?.yOffset ?? 0),
    filename: null,
    status: 'pending',
    exportName: extras?.exportName ?? null,
    parentTextId: extras?.parentTextId ?? null,
    collapsed: true,
  }
  upsertNode(node)
  return node
}

export interface RunOptions {
  quiet?: boolean
}

function reportError(prefix: string, err: unknown, quiet?: boolean): void {
  if (quiet) {
    console.error(prefix, err)
  } else {
    alert(`${prefix}：${String(err)}`)
  }
}

const truncate = (s: string, n = 40) =>
  s.length > n ? s.slice(0, n) + '…' : s

// returns the current task status, or undefined if the task has been removed.
const taskStatus = (taskId: string) =>
  useTasksStore.getState().tasks.find((t) => t.id === taskId)?.status

// Global FIFO queue: upstream QPS is strict, so generation API calls
// run one at a time across the whole app.
let _genQueue: Promise<void> = Promise.resolve()
function enqueueGen(fn: () => Promise<void>): void {
  const next = _genQueue.then(() => fn())
  // swallow errors so a single failure doesn't break the chain
  _genQueue = next.then(
    () => undefined,
    () => undefined,
  )
}

// Called inside a queued worker right before kicking the actual API call.
// Returns false if the task was cancelled while queued — caller should skip.
function activateQueuedTask(taskId: string): boolean {
  const status = taskStatus(taskId)
  if (status === 'cancelled') return false
  // reset startedAt so the elapsed timer reflects actual running time
  useTasksStore.getState().updateTask(taskId, {
    status: 'running',
    startedAt: Date.now(),
  })
  return true
}

export function runSpeechGeneration(
  textNode: TextNode,
  voiceId: string,
  paramOverrides: Partial<VoiceParams> | null,
  options?: RunOptions,
): void {
  const { projectName } = useCanvasStore.getState()
  if (!projectName) return
  const text = textNode.text.trim()
  if (!text) {
    if (!options?.quiet) alert('文本为空')
    return
  }

  const placeholder = createPendingAudio(textNode, 'voice', {
    exportName: textNode.exportName ?? null,
  })
  const audioId = placeholder.id
  const controller = new AbortController()
  const taskId = useTasksStore.getState().addTask({
    kind: 'speech',
    label: textNode.exportName?.trim() || truncate(text),
    audioNodeId: audioId,
    textNodeId: textNode.id,
    controller,
    status: 'queued',
  })

  enqueueGen(async () => {
    if (!activateQueuedTask(taskId)) {
      useCanvasStore.getState().removeNodes([audioId])
      return
    }
    try {
      const res = await generateSpeech(
        {
          projectName,
          text,
          voiceLibraryId: voiceId,
          paramOverrides: paramOverrides ?? null,
        },
        controller.signal,
      )
      if (taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        filename: res.filename,
        source: res.source,
        status: 'ready',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'done',
        finishedAt: Date.now(),
      })
    } catch (e) {
      if (isAbortError(e) || taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        status: 'failed',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'failed',
        error: String(e),
        finishedAt: Date.now(),
      })
      reportError('生成语音失败', e, options?.quiet)
    }
  })
}

export function runMusicGenerationFromText(
  textNode: TextNode,
  options?: { lengthMs?: number; forceInstrumental?: boolean; quiet?: boolean },
): void {
  const { projectName } = useCanvasStore.getState()
  if (!projectName) return
  const prompt = textNode.text.trim()
  if (!prompt) {
    if (!options?.quiet) alert('文本为空')
    return
  }
  const overrides = textNode.paramOverrides ?? {}
  const lengthMs =
    options?.lengthMs ?? overrides.lengthMs ?? DEFAULT_MUSIC_LENGTH_MS
  const forceInstrumental =
    options?.forceInstrumental ??
    overrides.forceInstrumental ??
    textNode.subtype === 'music_desc'

  const placeholder = createPendingAudio(textNode, 'music', {
    exportName: textNode.exportName ?? null,
    parentTextId: textNode.id,
  })
  const audioId = placeholder.id
  const controller = new AbortController()
  const taskId = useTasksStore.getState().addTask({
    kind: 'music',
    label: textNode.exportName?.trim() || truncate(prompt),
    audioNodeId: audioId,
    textNodeId: textNode.id,
    controller,
    status: 'queued',
  })

  enqueueGen(async () => {
    if (!activateQueuedTask(taskId)) {
      useCanvasStore.getState().removeNodes([audioId])
      return
    }
    try {
      const res = await generateMusic(
        {
          projectName,
          prompt,
          lengthMs,
          forceInstrumental,
        },
        controller.signal,
      )
      if (taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        filename: res.filename,
        musicSource: res.musicSource,
        status: 'ready',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'done',
        finishedAt: Date.now(),
      })
    } catch (e) {
      if (isAbortError(e) || taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        status: 'failed',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'failed',
        error: String(e),
        finishedAt: Date.now(),
      })
      reportError('生成音乐失败', e, options?.quiet)
    }
  })
}

export function runSfxGeneration(
  textNode: TextNode,
  options?: {
    durationSeconds?: number | null
    promptInfluence?: number
    loop?: boolean
    quiet?: boolean
  },
): void {
  const { projectName } = useCanvasStore.getState()
  if (!projectName) return
  const prompt = textNode.text.trim()
  if (!prompt) {
    if (!options?.quiet) alert('文本为空')
    return
  }
  const overrides = textNode.paramOverrides ?? {}
  const durationSeconds =
    options?.durationSeconds ?? overrides.durationSeconds ?? null
  const promptInfluence =
    options?.promptInfluence ??
    overrides.promptInfluence ??
    DEFAULT_SFX_PROMPT_INFLUENCE
  const loop = options?.loop ?? overrides.loop ?? false

  const placeholder = createPendingAudio(textNode, 'sfx', {
    exportName: textNode.exportName ?? null,
    parentTextId: textNode.id,
  })
  const audioId = placeholder.id
  const controller = new AbortController()
  const taskId = useTasksStore.getState().addTask({
    kind: 'sfx',
    label: textNode.exportName?.trim() || truncate(prompt),
    audioNodeId: audioId,
    textNodeId: textNode.id,
    controller,
    status: 'queued',
  })

  enqueueGen(async () => {
    if (!activateQueuedTask(taskId)) {
      useCanvasStore.getState().removeNodes([audioId])
      return
    }
    try {
      const res = await generateSfx(
        {
          projectName,
          prompt,
          durationSeconds,
          promptInfluence,
          loop,
        },
        controller.signal,
      )
      if (taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        filename: res.filename,
        sfxSource: res.sfxSource,
        status: 'ready',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'done',
        finishedAt: Date.now(),
      })
    } catch (e) {
      if (isAbortError(e) || taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        status: 'failed',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'failed',
        error: String(e),
        finishedAt: Date.now(),
      })
      reportError('生成音效失败', e, options?.quiet)
    }
  })
}

export function runMusicFromPlan(
  textNodeId: string,
  plan: CompositionPlan,
  options?: RunOptions,
): void {
  const { projectName, nodes } = useCanvasStore.getState()
  if (!projectName) return
  const anchor = nodes.find((n) => n.id === textNodeId) ?? { x: 0, y: 0 }

  const placeholder = createPendingAudio(anchor, 'music', {
    parentTextId: textNodeId,
  })
  const audioId = placeholder.id
  const controller = new AbortController()
  const firstSection = plan.sections[0]?.sectionName ?? 'plan'
  const taskId = useTasksStore.getState().addTask({
    kind: 'music_plan',
    label: `${firstSection} (${plan.sections.length} 段)`,
    audioNodeId: audioId,
    textNodeId,
    controller,
    status: 'queued',
  })

  enqueueGen(async () => {
    if (!activateQueuedTask(taskId)) {
      useCanvasStore.getState().removeNodes([audioId])
      return
    }
    try {
      const res = await generateMusicFromPlan(
        {
          projectName,
          compositionPlan: plan,
        },
        controller.signal,
      )
      if (taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        filename: res.filename,
        musicSource: res.musicSource,
        status: 'ready',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'done',
        finishedAt: Date.now(),
      })
    } catch (e) {
      if (isAbortError(e) || taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([audioId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(audioId, {
        status: 'failed',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'failed',
        error: String(e),
        finishedAt: Date.now(),
      })
      reportError('基于 plan 合成失败', e, options?.quiet)
    }
  })
}

const STEM_X_STEP = 220
const STEM_Y_OFFSET = 90

export function runStemSeparation(
  audioNode: AudioNode,
  options?: RunOptions,
): void {
  const { projectName } = useCanvasStore.getState()
  if (!projectName || !audioNode.filename) return

  const placeholderId = newId('stem')
  const placeholder: AudioNode = {
    id: placeholderId,
    kind: 'audio',
    subtype: 'music',
    x: audioNode.x,
    y: audioNode.y + STEM_Y_OFFSET,
    filename: null,
    status: 'pending',
    exportName: '分轨中…',
    collapsed: true,
  }
  useCanvasStore.getState().upsertNode(placeholder)

  const sourceFilename = audioNode.filename
  const controller = new AbortController()
  const taskId = useTasksStore.getState().addTask({
    kind: 'stems',
    label: `分轨 · ${audioNode.exportName?.trim() || sourceFilename.slice(0, 12)}`,
    audioNodeId: placeholderId,
    controller,
    status: 'queued',
  })

  enqueueGen(async () => {
    if (!activateQueuedTask(taskId)) {
      useCanvasStore.getState().removeNodes([placeholderId])
      return
    }
    try {
      const res = await separateStems(
        { projectName, filename: sourceFilename },
        controller.signal,
      )
      if (taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([placeholderId])
        return
      }
      useCanvasStore.getState().removeNodes([placeholderId])
      res.stems.forEach((stem, i) => {
        const node: AudioNode = {
          id: newId('stem'),
          kind: 'audio',
          subtype: 'music',
          x: audioNode.x + i * STEM_X_STEP,
          y: audioNode.y + STEM_Y_OFFSET,
          filename: stem.filename,
          stemSource: stem.stemSource,
          status: 'ready',
          exportName: stem.stem,
          collapsed: true,
        }
        useCanvasStore.getState().upsertNode(node)
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'done',
        finishedAt: Date.now(),
      })
    } catch (e) {
      if (isAbortError(e) || taskStatus(taskId) === 'cancelled') {
        useCanvasStore.getState().removeNodes([placeholderId])
        return
      }
      useCanvasStore.getState().patchNode<AudioNode>(placeholderId, {
        status: 'failed',
        exportName: '分轨失败',
      })
      useTasksStore.getState().updateTask(taskId, {
        status: 'failed',
        error: String(e),
        finishedAt: Date.now(),
      })
      reportError('分轨失败', e, options?.quiet)
    }
  })
}

export function runVoiceDesign(
  textNode: TextNode,
  voiceName: string,
  options?: RunOptions,
): void {
  const description = textNode.text.trim()
  if (!description) {
    if (!options?.quiet) alert('描述为空')
    return
  }
  useCanvasStore
    .getState()
    .patchNode<TextNode>(textNode.id, { status: 'pending' })

  const controller = new AbortController()
  const taskId = useTasksStore.getState().addTask({
    kind: 'voice_design',
    label: `音色: ${voiceName}`,
    textNodeId: textNode.id,
    controller,
    status: 'queued',
  })

  enqueueGen(async () => {
    if (!activateQueuedTask(taskId)) {
      useCanvasStore
        .getState()
        .patchNode<TextNode>(textNode.id, { status: undefined })
      return
    }
    try {
      const entry = await voiceDesign(
        { description, name: voiceName },
        controller.signal,
      )
      if (taskStatus(taskId) === 'cancelled') {
        useCanvasStore
          .getState()
          .patchNode<TextNode>(textNode.id, { status: undefined })
        return
      }
      useCanvasStore
        .getState()
        .patchNode<TextNode>(textNode.id, { status: 'ready' })
      await useLibraryStore.getState().refresh()
      useTasksStore.getState().updateTask(taskId, {
        status: 'done',
        finishedAt: Date.now(),
      })
      if (!options?.quiet) toast.success(`已设计音色：${entry.name}`)
    } catch (e) {
      if (isAbortError(e) || taskStatus(taskId) === 'cancelled') {
        useCanvasStore
          .getState()
          .patchNode<TextNode>(textNode.id, { status: undefined })
        return
      }
      useCanvasStore
        .getState()
        .patchNode<TextNode>(textNode.id, { status: 'failed' })
      useTasksStore.getState().updateTask(taskId, {
        status: 'failed',
        error: String(e),
        finishedAt: Date.now(),
      })
      reportError('音色设计失败', e, options?.quiet)
    }
  })
}
