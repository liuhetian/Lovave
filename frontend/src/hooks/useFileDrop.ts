import { useEffect, type RefObject } from 'react'

const isAudio = (f: File) =>
  f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac)$/i.test(f.name)

const HL = ['ring-2', 'ring-blue-400'] as const

export function useFileDrop(
  ref: RefObject<HTMLElement | null>,
  handler: (files: File[], e: DragEvent) => void,
) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let depth = 0
    const hasFiles = (e: DragEvent) =>
      !!e.dataTransfer &&
      Array.from(e.dataTransfer.items).some((i) => i.kind === 'file')

    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      el.classList.add(...HL)
    }
    const onLeave = () => {
      depth--
      if (depth <= 0) {
        depth = 0
        el.classList.remove(...HL)
      }
    }
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.files?.length) return
      e.preventDefault()
      depth = 0
      el.classList.remove(...HL)
      const files = Array.from(e.dataTransfer.files).filter(isAudio)
      if (files.length) handler(files, e)
    }
    el.addEventListener('dragenter', onEnter)
    el.addEventListener('dragleave', onLeave)
    el.addEventListener('dragover', onOver)
    el.addEventListener('drop', onDrop)
    return () => {
      el.removeEventListener('dragenter', onEnter)
      el.removeEventListener('dragleave', onLeave)
      el.removeEventListener('dragover', onOver)
      el.removeEventListener('drop', onDrop)
      el.classList.remove(...HL)
    }
  }, [ref, handler])
}
