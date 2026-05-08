import { ChevronUp, ChevronDown } from 'lucide-react'
import type { AudioNode, AudioSubtype } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'
import { useUIStore } from '../../store/uiStore'
import { MiniAudioPlayer } from './MiniAudioPlayer'
import { AudioEditPanel } from './AudioEditPanel'

interface Props {
  node: AudioNode
  collapsed: boolean
}

const SUBTYPE_LABEL: Record<AudioSubtype, string> = {
  voice: '语音',
  music: '音乐',
  sfx: '音效',
}

function audioLabel(node: AudioNode): string {
  const name = node.exportName?.trim()
  if (name) return name
  const txt = node.source?.textContent?.trim()
  if (txt) return txt.length > 5 ? txt.slice(0, 5) + '…' : txt
  return ''
}

export function AudioNodeView({ node, collapsed }: Props) {
  const projectName = useCanvasStore((s) => s.projectName)
  const patchNode = useCanvasStore((s) => s.patchNode)
  const audioEditNodeId = useUIStore((s) => s.audioEditNodeId)
  const closeAudioEdit = useUIStore((s) => s.closeAudioEdit)
  const isEditing = audioEditNodeId === node.id
  const url =
    node.filename && projectName
      ? `/api/audio/${encodeURIComponent(projectName)}/${node.filename}`
      : null

  if (collapsed) {
    return url ? (
      <MiniAudioPlayer key={url} url={url} compact label={audioLabel(node)} />
    ) : (
      <div className="text-xs text-gray-300 italic">
        {node.status === 'pending' ? '生成中…' : '（空）'}
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {url ? (
        <MiniAudioPlayer key={url} url={url} />
      ) : (
        <div className="text-xs text-gray-300 italic">
          {node.status === 'pending' ? '生成中…' : '（空）'}
        </div>
      )}
      {node.source && (
        <div
          className="text-[10px] text-gray-400 truncate"
          title={node.source.textContent}
        >
          “{node.source.textContent}”
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        {node.status === 'pending' ? (
          <span className="text-[10px] font-medium text-blue-500 animate-pulse">
            · 生成中
          </span>
        ) : node.status === 'failed' ? (
          <span className="text-[10px] font-medium text-red-500">· 失败</span>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-0.5">
          <button
            data-no-drag
            onClick={() =>
              patchNode<AudioNode>(node.id, { collapsed: !node.collapsed })
            }
            className="px-1 py-0.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700"
            title={node.collapsed ? '持久展开' : '收起'}
          >
            {node.collapsed ? (
              <ChevronDown size={12} />
            ) : (
              <ChevronUp size={12} />
            )}
          </button>
          <span className="text-[10px] text-gray-400 px-1 py-0.5">
            {SUBTYPE_LABEL[node.subtype]}
          </span>
        </div>
      </div>
      {isEditing && url && (
        <AudioEditPanel
          node={node}
          url={url}
          onClose={closeAudioEdit}
        />
      )}
    </div>
  )
}
