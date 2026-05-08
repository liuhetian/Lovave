import type { CanvasNode } from '../../types'
import { TextNodeView } from './TextNodeView'
import { AudioNodeView } from './AudioNodeView'
import { VoiceCardView } from './VoiceCardView'
import { NodeLabel } from './NodeLabel'
import { useUIStore } from '../../store/uiStore'

interface Props {
  node: CanvasNode
  selected: boolean
  highlighted?: boolean
  concatIndex?: number | null
}

export function NodeWrapper({
  node,
  selected,
  highlighted,
  concatIndex,
}: Props) {
  const editing = useUIStore((s) => s.editingNodeId === node.id)
  const collapsible = node.kind === 'text' || node.kind === 'audio'
  const collapsed =
    collapsible && !editing && !selected && !!node.collapsed
  const showLabel = collapsible && !collapsed
  return (
    <div
      data-node-id={node.id}
      className="absolute pointer-events-auto select-none w-[260px]"
      style={{ left: node.x, top: node.y }}
    >
      {showLabel && <NodeLabel node={node} selected={selected} />}
      {concatIndex != null && (
        <div className="absolute -top-2 -left-2 z-10 w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center shadow ring-2 ring-white tabular-nums">
          {concatIndex}
        </div>
      )}
      <div
        className={`rounded-xl border bg-white shadow-sm ${
          collapsed ? 'px-2.5 py-1.5' : 'px-3 py-2'
        } ${
          selected
            ? 'border-blue-500 ring-2 ring-blue-200'
            : highlighted
              ? 'border-emerald-400 ring-2 ring-emerald-200'
              : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        {node.kind === 'text' && (
          <TextNodeView node={node} collapsed={collapsed} />
        )}
        {node.kind === 'audio' && (
          <AudioNodeView node={node} collapsed={collapsed} />
        )}
        {node.kind === 'voice_card' && <VoiceCardView node={node} />}
      </div>
    </div>
  )
}
