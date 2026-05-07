import { useEffect, useRef, useState } from 'react'
import type { AudioNode, TextNode } from '../../types'
import { useCanvasStore } from '../../store/canvasStore'

interface Props {
  node: TextNode | AudioNode
  selected: boolean
}

export function NodeLabel({ node, selected }: Props) {
  const patchNode = useCanvasStore((s) => s.patchNode)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editing])

  const start = () => {
    setDraft(node.exportName ?? '')
    setEditing(true)
  }

  const commit = () => {
    const v = draft.trim()
    patchNode<TextNode | AudioNode>(node.id, { exportName: v || null })
    setEditing(false)
  }

  const cancel = () => {
    setEditing(false)
  }

  const borderColor = selected ? 'border-blue-400' : 'border-gray-200'
  const bgColor = selected ? 'bg-blue-50' : 'bg-gray-50'

  if (editing) {
    return (
      <div
        data-no-drag
        className={`absolute -top-3 left-3 z-10 rounded-md border ${borderColor} bg-white shadow-sm`}
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              cancel()
            }
          }}
          placeholder="文件名"
          className="bg-transparent outline-none text-[10px] px-2 py-0.5 w-32"
        />
      </div>
    )
  }

  const display = node.exportName?.trim()
  return (
    <button
      data-no-drag
      onClick={start}
      title={display ? `文件名：${display}` : '设置导出文件名'}
      className={`absolute -top-3 left-3 z-10 rounded-md border ${borderColor} ${bgColor} px-2 py-0.5 text-[10px] max-w-[180px] truncate hover:bg-white transition-colors ${
        display ? 'text-gray-600' : 'text-gray-400 italic'
      }`}
    >
      {display || '+ 文件名'}
    </button>
  )
}
