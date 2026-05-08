import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useCanvasStore } from '../store/canvasStore'
import { useUIStore } from '../store/uiStore'
import {
  type Transform,
  applyZoom,
  screenToWorld,
} from './viewport'
import {
  DRAG_THRESHOLD,
  nodeIntersectsMarquee,
  snapVal,
} from './interactions'
import { NodeWrapper } from './nodes/NodeWrapper'
import type {
  AudioNode,
  CanvasNode,
  TextNode,
  VoiceCardNode,
} from '../types'
import { newId } from '../utils/id'
import { useFileDrop } from '../hooks/useFileDrop'
import { uploadToProject } from '../api/projects'
import { useLibraryStore } from '../store/libraryStore'
import { findRelated } from '../utils/matchOrphan'
import { arrangeAll, arrangeChildrenOf } from '../utils/layout'
import { toast } from '../store/toastStore'
import {
  Type,
  ZoomIn,
  ZoomOut,
  Sparkles,
  Trash2,
  Download,
  ChevronsDownUp,
  ChevronsUpDown,
  Music,
  Layers,
  ListTree,
  LayoutGrid,
  AudioLines,
  Combine,
  SlidersHorizontal,
} from 'lucide-react'
import { downloadZip } from '../api/audio'
import { generateMusicPlan } from '../api/generate'
import { runStemSeparation } from './nodes/musicActions'
import { runConcatEdit } from './nodes/editActions'

type DragMode = 'none' | 'pending' | 'pan' | 'marquee' | 'drag'

interface DragState {
  mode: DragMode
  // screen-space anchor at mousedown
  startScreenX: number
  startScreenY: number
  // world-space anchor at mousedown (for marquee/drag)
  startWorldX: number
  startWorldY: number
  // last screen pos
  lastScreenX: number
  lastScreenY: number
  // for drag: original positions of selected nodes by id
  origPositions: Map<string, { x: number; y: number }>
  // for drag: whether modifier was additive (shift) at mousedown
  hitNodeId: string | null
  additive: boolean
}

const FRESH_DRAG: DragState = {
  mode: 'none',
  startScreenX: 0,
  startScreenY: 0,
  startWorldX: 0,
  startWorldY: 0,
  lastScreenX: 0,
  lastScreenY: 0,
  origPositions: new Map(),
  hitNodeId: null,
  additive: false,
}

const findNodeId = (target: EventTarget | null): string | null => {
  let el = target as HTMLElement | null
  while (el) {
    if (el.dataset?.nodeId) return el.dataset.nodeId
    if (el.dataset?.noDrag !== undefined) return '__nodrag__'
    el = el.parentElement
  }
  return null
}

export function Canvas() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const bgRef = useRef<HTMLDivElement | null>(null)

  const transformRef = useRef<Transform>({ x: 0, y: 0, scale: 1 })
  const dragRef = useRef<DragState>({ ...FRESH_DRAG, origPositions: new Map() })

  const nodes = useCanvasStore((s) => s.nodes)
  const selection = useCanvasStore((s) => s.selection)
  const viewport = useCanvasStore((s) => s.viewport)
  const setViewport = useCanvasStore((s) => s.setViewport)
  const setSelection = useCanvasStore((s) => s.setSelection)
  const toggleSelection = useCanvasStore((s) => s.toggleSelection)
  const upsertNode = useCanvasStore((s) => s.upsertNode)
  const patchNode = useCanvasStore((s) => s.patchNode)
  const patchNodes = useCanvasStore((s) => s.patchNodes)
  const projectName = useCanvasStore((s) => s.projectName)
  const voices = useLibraryStore((s) => s.voices)

  const related = useMemo(() => {
    if (selection.size !== 1) return new Set<string>()
    const [id] = [...selection]
    const node = nodes.find((n) => n.id === id)
    if (!node) return new Set<string>()
    const byId = new Map(voices.map((v) => [v.id, { params: v.params }]))
    return findRelated(node, nodes, byId)
  }, [selection, nodes, voices])

  // when 2+ audio nodes are selected, show their concat order.
  // order = selection iteration order (Set preserves insertion order):
  //   - ctrl-click adds in click order
  //   - marquee inserts in spatial (y,x) order at the moment of release
  // → user always sees the actual order that runConcatEdit will use.
  const concatOrder = useMemo(() => {
    const map = new Map<string, number>()
    if (selection.size < 2) return map
    const byId = new Map(nodes.map((n) => [n.id, n]))
    let i = 0
    for (const id of selection) {
      const n = byId.get(id)
      if (n && n.kind === 'audio' && n.filename) {
        i += 1
        map.set(id, i)
      }
    }
    if (i < 2) return new Map<string, number>()
    return map
  }, [selection, nodes])

  const editingNodeId = useUIStore((s) => s.editingNodeId)
  const setEditingNode = useUIStore((s) => s.setEditingNode)
  const spaceDown = useUIStore((s) => s.spaceDown)
  const setSpaceDown = useUIStore((s) => s.setSpaceDown)
  const marquee = useUIStore((s) => s.marquee)
  const setMarquee = useUIStore((s) => s.setMarquee)
  const showContextMenu = useUIStore((s) => s.showContextMenu)
  const openGenerateDialog = useUIStore((s) => s.openGenerateDialog)
  const openBatchGenerateDialog = useUIStore((s) => s.openBatchGenerateDialog)
  const openCompositionPlanDialog = useUIStore((s) => s.openCompositionPlanDialog)
  const toolMode = useUIStore((s) => s.toolMode)
  const setToolMode = useUIStore((s) => s.setToolMode)
  const removeNodes = useCanvasStore((s) => s.removeNodes)
  const wantsPan = spaceDown || toolMode === 'pan'

  // sync transform from store viewport when it changes externally (e.g. project load)
  useEffect(() => {
    transformRef.current = { ...viewport }
    applyTransform()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport.x, viewport.y, viewport.scale])

  const applyTransform = () => {
    const t = transformRef.current
    if (contentRef.current) {
      contentRef.current.style.transform = `translate(${t.x}px, ${t.y}px) scale(${t.scale})`
    }
    if (bgRef.current) {
      bgRef.current.style.backgroundSize = `${32 * t.scale}px ${32 * t.scale}px`
      bgRef.current.style.backgroundPosition = `${t.x}px ${t.y}px`
    }
  }

  // wheel zoom — non-passive listener required to preventDefault
  useEffect(() => {
    const c = containerRef.current
    if (!c) return
    const onWheel = (e: WheelEvent) => {
      // let scrollable card content (long text, etc.) handle its own wheel
      let el = e.target as HTMLElement | null
      while (el && el !== c) {
        if (el.dataset && el.dataset.scrollable !== undefined) {
          const canScrollY = el.scrollHeight > el.clientHeight
          if (canScrollY) return
        }
        el = el.parentElement
      }
      e.preventDefault()
      const rect = c.getBoundingClientRect()
      const ax = e.clientX - rect.left
      const ay = e.clientY - rect.top
      const next = applyZoom(transformRef.current, ax, ay, e.deltaY * -0.002)
      transformRef.current = next
      applyTransform()
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [])

  // Space tracking — must avoid scrolling page
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const inEditor =
        !!t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable)
      if (e.code === 'Space') {
        if (!inEditor) {
          e.preventDefault()
          setSpaceDown(true)
        }
      }
      if (e.key === 'Tab' && !inEditor && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        const cur = useUIStore.getState().toolMode
        setToolMode(cur === 'pan' ? 'select' : 'pan')
      }
      if (e.key === 'Escape') {
        setEditingNode(null)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [setSpaceDown, setEditingNode, setToolMode])

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return // only left button initiates drags
    const c = containerRef.current!
    const rect = c.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const world = screenToWorld(transformRef.current, sx, sy)

    const hitId = findNodeId(e.target)
    if (hitId === '__nodrag__') return // editing textarea — ignore

    const additive = e.shiftKey || e.metaKey || e.ctrlKey

    const state = dragRef.current
    state.mode = 'pending'
    state.startScreenX = sx
    state.startScreenY = sy
    state.startWorldX = world.x
    state.startWorldY = world.y
    state.lastScreenX = sx
    state.lastScreenY = sy
    state.hitNodeId = hitId
    state.additive = additive
    state.origPositions = new Map()

    if (hitId) {
      // record positions for potential drag of selected set
      const sel = useCanvasStore.getState().selection
      const willDragIds = sel.has(hitId) ? new Set(sel) : new Set([hitId])
      const allNodes = useCanvasStore.getState().nodes
      for (const n of allNodes) {
        if (willDragIds.has(n.id)) {
          state.origPositions.set(n.id, { x: n.x, y: n.y })
        }
      }
    }
  }

  const onMouseMove = (e: React.MouseEvent) => {
    const state = dragRef.current
    if (state.mode === 'none') return
    const c = containerRef.current!
    const rect = c.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const dxScreen = sx - state.startScreenX
    const dyScreen = sy - state.startScreenY
    const dist = Math.hypot(dxScreen, dyScreen)

    // promote pending → real mode after threshold
    if (state.mode === 'pending') {
      if (dist < DRAG_THRESHOLD) return
      if (state.hitNodeId) {
        // dragging node(s); if not yet selected, select hit alone
        const sel = useCanvasStore.getState().selection
        if (!sel.has(state.hitNodeId)) {
          setSelection([state.hitNodeId])
          state.origPositions = new Map([
            [
              state.hitNodeId,
              {
                x: useCanvasStore
                  .getState()
                  .nodes.find((n) => n.id === state.hitNodeId)!.x,
                y: useCanvasStore
                  .getState()
                  .nodes.find((n) => n.id === state.hitNodeId)!.y,
              },
            ],
          ])
        }
        state.mode = 'drag'
      } else if (wantsPan) {
        state.mode = 'pan'
      } else {
        state.mode = 'marquee'
      }
    }

    if (state.mode === 'pan') {
      transformRef.current = {
        ...transformRef.current,
        x: transformRef.current.x + (sx - state.lastScreenX),
        y: transformRef.current.y + (sy - state.lastScreenY),
      }
      applyTransform()
    } else if (state.mode === 'drag') {
      const t = transformRef.current
      const dx = (sx - state.startScreenX) / t.scale
      const dy = (sy - state.startScreenY) / t.scale
      const snap = e.altKey
      for (const [id, orig] of state.origPositions) {
        patchNode(id, {
          x: snapVal(orig.x + dx, snap),
          y: snapVal(orig.y + dy, snap),
        })
      }
    } else if (state.mode === 'marquee') {
      const world = screenToWorld(transformRef.current, sx, sy)
      setMarquee({
        x0: state.startWorldX,
        y0: state.startWorldY,
        x1: world.x,
        y1: world.y,
      })
    }

    state.lastScreenX = sx
    state.lastScreenY = sy
  }

  const onMouseUp = (e: React.MouseEvent) => {
    // symmetrical with onMouseDown — only left button finishes the drag/click cycle.
    // right/middle button mouseups must not toggle selection, otherwise a right-click
    // would consume the previous-left-click's hitNodeId and silently deselect that node
    // before the context menu even opens.
    if (e.button !== 0) return
    const state = dragRef.current
    const wasMode = state.mode
    state.mode = 'none'

    // onMouseDown returned early (e.g. clicked on a `data-no-drag` element like
    // NodeLabel/MiniAudioPlayer controls). Do NOT treat the mouseup as a blank-canvas
    // click — that would clear selection and unmount the very label the user just clicked.
    if (wasMode === 'none') {
      state.hitNodeId = null
      state.additive = false
      return
    }

    if (wasMode === 'pan') {
      setViewport({ ...transformRef.current })
      state.hitNodeId = null
      state.additive = false
      return
    }
    if (wasMode === 'drag') {
      // already committed via patchNode each move
      state.hitNodeId = null
      state.additive = false
      return
    }
    if (wasMode === 'marquee') {
      const m = useUIStore.getState().marquee
      if (m) {
        const allNodes = useCanvasStore.getState().nodes
        // marquee can't express order — fall back to spatial (y then x)
        // so that any subsequent ctrl-clicks naturally append after the spatial group.
        const ids = allNodes
          .filter((n) => nodeIntersectsMarquee(m, n))
          .slice()
          .sort((a, b) => a.y - b.y || a.x - b.x)
          .map((n) => n.id)
        if (state.additive) {
          const next = new Set(useCanvasStore.getState().selection)
          ids.forEach((id) => next.add(id))
          setSelection([...next])
        } else {
          setSelection(ids)
        }
      }
      setMarquee(null)
      state.hitNodeId = null
      state.additive = false
      return
    }

    // mode === 'pending' → simple click
    if (state.hitNodeId) {
      toggleSelection(state.hitNodeId, state.additive)
    } else if (!state.additive) {
      setSelection([])
      // also exit any editing state if you click on blank
      if (editingNodeId) setEditingNode(null)
    }
    state.hitNodeId = null
    state.additive = false
    void e
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    const id = findNodeId(e.target)
    if (id && id !== '__nodrag__') {
      const n = useCanvasStore.getState().nodes.find((x) => x.id === id)
      if (n && n.kind === 'text') setEditingNode(id)
    }
  }

  const createTextAt = (worldX: number, worldY: number) => {
    const node: TextNode = {
      id: newId('text'),
      kind: 'text',
      subtype: 'speech',
      text: '',
      x: worldX,
      y: worldY,
      collapsed: true,
    }
    upsertNode(node)
    setSelection([node.id])
    setEditingNode(node.id)
  }

  const zoomBy = (anchorScreenX: number, anchorScreenY: number, delta: number) => {
    const next = applyZoom(transformRef.current, anchorScreenX, anchorScreenY, delta)
    transformRef.current = next
    applyTransform()
    setViewport({ ...next })
  }

  const onContextMenu = (e: React.MouseEvent) => {
    if (!projectName) return
    e.preventDefault()
    const c = containerRef.current
    if (!c) return
    const rect = c.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const id = findNodeId(e.target)

    if (id && id !== '__nodrag__') {
      const stateNow = useCanvasStore.getState()
      const wasSelected = stateNow.selection.has(id)
      if (!wasSelected) setSelection([id])
      const finalSel = wasSelected ? new Set(stateNow.selection) : new Set([id])
      // iterate finalSel (insertion order) so downstream features that care about
      // order (e.g. concat) match the badge numbering shown to the user.
      const byId = new Map(stateNow.nodes.map((n) => [n.id, n]))
      const selNodes: typeof stateNow.nodes = []
      for (const sid of finalSel) {
        const n = byId.get(sid)
        if (n) selNodes.push(n)
      }

      if (selNodes.length > 1) {
        const speechIds = selNodes
          .filter(
            (n) =>
              n.kind === 'text' &&
              n.subtype === 'speech' &&
              n.text.trim() !== '',
          )
          .map((n) => n.id)
        const audioItems = selNodes
          .filter((n) => n.kind === 'audio' && n.filename)
          .map((n) => ({
            filename: (n as { filename?: string | null }).filename!,
            exportName:
              (n as { exportName?: string | null }).exportName ?? null,
          }))
        // concat candidates: order follows the selection (selNodes already in selection order)
        const concatAudios = selNodes.filter(
          (n): n is AudioNode =>
            n.kind === 'audio' && !!(n as AudioNode).filename,
        )
        const collapsibleNodes = selNodes.filter(
          (n): n is TextNode | AudioNode =>
            n.kind === 'text' || n.kind === 'audio',
        )
        const expandedCnt = collapsibleNodes.filter((n) => !n.collapsed).length
        const collapsedCnt = collapsibleNodes.length - expandedCnt
        const shouldCollapse = expandedCnt > collapsedCnt
        showContextMenu(e.clientX, e.clientY, [
          {
            label: `批量生成 (${speechIds.length})`,
            icon: <Sparkles size={14} />,
            disabled: speechIds.length === 0,
            onClick: () => openBatchGenerateDialog(speechIds),
          },
          {
            label: `批量下载 (${audioItems.length})`,
            icon: <Download size={14} />,
            disabled: audioItems.length === 0,
            onClick: () => {
              if (!projectName) return
              downloadZip({ projectName, items: audioItems }).catch((err) =>
                alert(`批量下载失败：${String(err)}`),
              )
            },
          },
          {
            label: `按顺序拼接 (${concatAudios.length})`,
            icon: <Combine size={14} />,
            disabled: concatAudios.length < 2,
            onClick: () => {
              void runConcatEdit(concatAudios)
            },
          },
          ...(collapsibleNodes.length > 0
            ? [
                {
                  label: `${shouldCollapse ? '批量收起' : '批量展开'} (${collapsibleNodes.length})`,
                  icon: shouldCollapse ? (
                    <ChevronsDownUp size={14} />
                  ) : (
                    <ChevronsUpDown size={14} />
                  ),
                  onClick: () => {
                    for (const n of collapsibleNodes) {
                      if (n.kind === 'text') {
                        patchNode<TextNode>(n.id, { collapsed: shouldCollapse })
                      } else {
                        patchNode<AudioNode>(n.id, { collapsed: shouldCollapse })
                      }
                    }
                  },
                },
              ]
            : []),
          {
            label: '删除',
            icon: <Trash2 size={14} />,
            danger: true,
            onClick: () => removeNodes([...finalSel]),
          },
        ])
        return
      }

      const target = selNodes[0]
      const isText = target?.kind === 'text'
      const isSpeechLike =
        isText &&
        (target.subtype === 'speech' || target.subtype === 'voice_desc')
      const isMusicText =
        isText &&
        (target.subtype === 'music_desc' ||
          target.subtype === 'music_lyrics')
      const isSfxText = isText && target.subtype === 'sfx_desc'
      const isDownloadable =
        target?.kind === 'audio' && !!target.filename && !!projectName
      const dlFilename =
        target?.kind === 'audio' ? (target.filename ?? null) : null
      const dlExport =
        target?.kind === 'audio' ? (target.exportName ?? null) : null
      const isMusicAudio =
        target?.kind === 'audio' &&
        target.subtype === 'music' &&
        !!target.filename
      const items = [] as import('../store/uiStore').ContextMenuItem[]
      if (isSpeechLike) {
        items.push({
          label: '生成…',
          icon: <Sparkles size={14} />,
          onClick: () => openGenerateDialog(id),
        })
      }
      if (isSfxText) {
        items.push({
          label: '生成音效…',
          icon: <AudioLines size={14} />,
          onClick: () => openGenerateDialog(id),
        })
      }
      if (isMusicText && isText) {
        const textNode = target as TextNode
        const isLyrics = textNode.subtype === 'music_lyrics'
        items.push({
          label: isLyrics ? '生成音乐(带人声)…' : '生成音乐…',
          icon: <Music size={14} />,
          onClick: () => openGenerateDialog(id),
        })
        items.push({
          label: '生成结构(plan)…',
          icon: <ListTree size={14} />,
          onClick: () => {
            void (async () => {
              try {
                const overrides = textNode.paramOverrides ?? {}
                const plan = await generateMusicPlan({
                  prompt: textNode.text.trim() || textNode.subtype,
                  lengthMs: overrides.lengthMs,
                })
                openCompositionPlanDialog({
                  textNodeId: textNode.id,
                  plan,
                })
              } catch (err) {
                alert(`生成 plan 失败：${String(err)}`)
              }
            })()
          },
        })
      }
      if (isDownloadable) {
        items.push({
          label: '下载',
          icon: <Download size={14} />,
          onClick: () => {
            if (!projectName || !dlFilename) return
            downloadZip({
              projectName,
              items: [{ filename: dlFilename, exportName: dlExport }],
            }).catch((err) => alert(`下载失败：${String(err)}`))
          },
        })
      }
      if (isMusicAudio && target.kind === 'audio') {
        const audioNode = target as AudioNode
        items.push({
          label: '分轨',
          icon: <Layers size={14} />,
          onClick: () => {
            void runStemSeparation(audioNode)
          },
        })
      }
      if (target?.kind === 'audio' && !!target.filename) {
        const audioNode = target as AudioNode
        items.push({
          label: '编辑…',
          icon: <SlidersHorizontal size={14} />,
          onClick: () => {
            useUIStore.getState().openAudioEdit(audioNode.id)
            patchNode<AudioNode>(audioNode.id, { collapsed: false })
          },
        })
      }
      if (isText) {
        items.push({
          label: '整理子节点',
          icon: <LayoutGrid size={14} />,
          onClick: () => {
            const allNodes = useCanvasStore.getState().nodes
            const byId = new Map(voices.map((v) => [v.id, { params: v.params }]))
            const patches = arrangeChildrenOf(target.id, allNodes, byId)
            if (patches.length === 0) {
              toast.info('该文本没有可整理的子节点')
              return
            }
            patchNodes(patches)
            toast.success(`已整理 ${patches.length} 个子节点`)
          },
        })
      }
      items.push({
        label: '删除',
        icon: <Trash2 size={14} />,
        danger: true,
        onClick: () => removeNodes([id]),
      })
      showContextMenu(e.clientX, e.clientY, items)
      return
    }

    // blank canvas menu
    const world = screenToWorld(transformRef.current, sx, sy)
    showContextMenu(e.clientX, e.clientY, [
      {
        label: '创建文字',
        icon: <Type size={14} />,
        onClick: () => createTextAt(world.x, world.y),
      },
      {
        label: '整理全部',
        icon: <LayoutGrid size={14} />,
        onClick: () => {
          const allNodes = useCanvasStore.getState().nodes
          const byId = new Map(voices.map((v) => [v.id, { params: v.params }]))
          const patches = arrangeAll(allNodes, byId)
          if (patches.length === 0) {
            toast.info('画布上没有需要整理的节点')
            return
          }
          patchNodes(patches)
          toast.success(`已整理 ${patches.length} 个节点`)
        },
      },
      {
        label: '放大',
        icon: <ZoomIn size={14} />,
        onClick: () => zoomBy(sx, sy, 0.4),
      },
      {
        label: '缩小',
        icon: <ZoomOut size={14} />,
        onClick: () => zoomBy(sx, sy, -0.4),
      },
    ])
  }

  const onMouseLeave = () => {
    if (dragRef.current.mode !== 'none') {
      onMouseUpFallback()
    }
  }

  const onMouseUpFallback = () => {
    const state = dragRef.current
    state.mode = 'none'
    if (useUIStore.getState().marquee) setMarquee(null)
  }

  const handleFileDrop = useCallback(
    async (files: File[], e: DragEvent) => {
      const name = useCanvasStore.getState().projectName
      if (!name) return
      const c = containerRef.current
      if (!c) return
      const rect = c.getBoundingClientRect()
      const world = screenToWorld(
        transformRef.current,
        e.clientX - rect.left,
        e.clientY - rect.top,
      )
      let yOff = 0
      for (const file of files) {
        try {
          const res = await uploadToProject(name, file)
          const node: AudioNode = {
            id: newId('audio'),
            kind: 'audio',
            subtype: 'voice',
            x: world.x,
            y: world.y + yOff,
            filename: res.filename,
            status: 'ready',
            collapsed: true,
          }
          useCanvasStore.getState().upsertNode(node)
          yOff += 80
        } catch (err) {
          alert(`upload failed: ${String(err)}`)
        }
      }
    },
    [],
  )
  useFileDrop(containerRef, handleFileDrop)

  // voice card drop from library panel
  useEffect(() => {
    const c = containerRef.current
    if (!c) return
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('application/x-voice-id')) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    }
    const onDrop = (e: DragEvent) => {
      const voiceId = e.dataTransfer?.getData('application/x-voice-id')
      if (!voiceId) return
      e.preventDefault()
      const name = useCanvasStore.getState().projectName
      if (!name) return
      const rect = c.getBoundingClientRect()
      const world = screenToWorld(
        transformRef.current,
        e.clientX - rect.left,
        e.clientY - rect.top,
      )
      const node: VoiceCardNode = {
        id: newId('vc'),
        kind: 'voice_card',
        voiceLibraryId: voiceId,
        x: world.x,
        y: world.y,
      }
      useCanvasStore.getState().upsertNode(node)
    }
    c.addEventListener('dragover', onOver)
    c.addEventListener('drop', onDrop)
    return () => {
      c.removeEventListener('dragover', onOver)
      c.removeEventListener('drop', onDrop)
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden select-none"
      style={{
        cursor: wantsPan ? 'grab' : 'default',
      }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseLeave}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <div
        ref={bgRef}
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle, #cbd5e1 1.2px, transparent 1.2px)',
          backgroundSize: '32px 32px',
          backgroundPosition: '0 0',
        }}
      />
      <div
        ref={contentRef}
        className="absolute top-0 left-0 pointer-events-none"
        style={{ transformOrigin: '0 0' }}
      >
        {nodes.map((n: CanvasNode) => (
          <NodeWrapper
            key={n.id}
            node={n}
            selected={selection.has(n.id)}
            highlighted={related.has(n.id)}
            concatIndex={concatOrder.get(n.id) ?? null}
          />
        ))}
      </div>

      {marquee && <MarqueeOverlay m={marquee} t={transformRef.current} />}
    </div>
  )
}

function MarqueeOverlay({
  m,
  t,
}: {
  m: { x0: number; y0: number; x1: number; y1: number }
  t: Transform
}) {
  const x = Math.min(m.x0, m.x1) * t.scale + t.x
  const y = Math.min(m.y0, m.y1) * t.scale + t.y
  const w = Math.abs(m.x1 - m.x0) * t.scale
  const h = Math.abs(m.y1 - m.y0) * t.scale
  return (
    <div
      className="absolute pointer-events-none border border-blue-400 bg-blue-400/10"
      style={{ left: x, top: y, width: w, height: h }}
    />
  )
}
