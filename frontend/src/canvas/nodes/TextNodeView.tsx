import { useEffect, useRef, useState } from 'react'
import { Settings, ChevronUp, ChevronDown } from 'lucide-react'
import type { TextNode, TextSubtype } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'
import { useUIStore } from '../../store/uiStore'

interface Props {
  node: TextNode
  collapsed: boolean
}

const SUBTYPE_LABEL: Record<TextSubtype, string> = {
  speech: '语音',
  voice_desc: '音色描述',
  sfx_desc: '音效描述',
  music_desc: '音乐描述',
  music_lyrics: '音乐歌词',
}

const PLACEHOLDER: Record<TextSubtype, string> = {
  speech: '输入要合成的文字…',
  voice_desc: '描述一种音色（如：沉稳的中年男性）…',
  sfx_desc: '描述一个音效（v1 暂未支持生成）…',
  music_desc: '描述一段音乐（v1 暂未支持生成）…',
  music_lyrics: '输入歌词（v1 暂未支持生成）…',
}

export function TextNodeView({ node, collapsed }: Props) {
  const editing = useUIStore((s) => s.editingNodeId === node.id)
  const setEditingNode = useUIStore((s) => s.setEditingNode)
  const patchNode = useCanvasStore((s) => s.patchNode)
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const [showTypeMenu, setShowTypeMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (editing) {
      taRef.current?.focus()
      taRef.current?.select()
    }
  }, [editing])

  useEffect(() => {
    if (!showTypeMenu) return
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return
      setShowTypeMenu(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [showTypeMenu])

  if (collapsed) {
    return (
      <div
        className="text-sm text-gray-700 truncate min-h-[1.25rem]"
        title={node.text}
      >
        {node.text || (
          <span className="text-gray-300 italic">
            {PLACEHOLDER[node.subtype]}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {editing ? (
        <textarea
          ref={taRef}
          data-no-drag
          className="w-full text-sm bg-transparent outline-none resize-none"
          rows={Math.min(8, Math.max(1, node.text.split('\n').length))}
          placeholder={PLACEHOLDER[node.subtype]}
          value={node.text}
          onChange={(e) =>
            patchNode<TextNode>(node.id, { text: e.target.value })
          }
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setEditingNode(null)
            }
          }}
          onBlur={() => setEditingNode(null)}
        />
      ) : (
        <div className="text-sm text-gray-700 break-words min-h-[1.25rem] whitespace-pre-wrap">
          {node.text || (
            <span className="text-gray-300 italic">
              {PLACEHOLDER[node.subtype]}
            </span>
          )}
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
          {!editing && (
            <button
              data-no-drag
              onClick={() =>
                patchNode<TextNode>(node.id, { collapsed: !node.collapsed })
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
          )}
          <div className="relative" ref={menuRef}>
            <button
              data-no-drag
              onClick={() => setShowTypeMenu((v) => !v)}
              className="px-1 py-0.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center gap-1"
              title="切换类型"
            >
              <span className="text-[10px]">{SUBTYPE_LABEL[node.subtype]}</span>
              <Settings size={11} />
            </button>
            {showTypeMenu && (
              <div className="absolute bottom-full right-0 mb-1 bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[120px] z-10">
                {(Object.keys(SUBTYPE_LABEL) as TextSubtype[]).map((s) => (
                  <button
                    key={s}
                    data-no-drag
                    onClick={() => {
                      patchNode<TextNode>(node.id, {
                        subtype: s,
                        status: undefined,
                      })
                      setShowTypeMenu(false)
                    }}
                    className={`w-full px-3 py-1.5 text-xs text-left hover:bg-gray-100 ${
                      s === node.subtype ? 'text-blue-600 font-medium' : 'text-gray-700'
                    }`}
                  >
                    {SUBTYPE_LABEL[s]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
