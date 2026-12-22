import { useEffect, useRef, useState } from 'react'
import { fetchFileBlob } from '../../lib/drive'
import type { FileRow } from '../../lib/types'
import { FileGlyph } from './fileKinds'

// Miniatures : chargées seulement quand elles deviennent visibles, 3 à la fois, et gardées en mémoire.
const cache = new Map<string, string>()
let running = 0
const queue: (() => void)[] = []
function run(task: () => Promise<void>) {
  const go = () => { running++; task().finally(() => { running--; queue.shift()?.() }) }
  if (running < 3) go(); else queue.push(go)
}

export const THUMB_MAX_BYTES = 1.5 * 1024 * 1024

export default function Thumb({ file, size }: { file: FileRow; size: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState<string | null>(cache.get(file.id) ?? null)
  const eligible = /^image\/(png|jpe?g|gif|webp)$/.test(file.mime_type ?? '') && file.size_bytes <= THUMB_MAX_BYTES

  useEffect(() => {
    if (!eligible || url || !ref.current) return
    let dead = false
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return
      io.disconnect()
      run(async () => {
        try {
          const blob = await fetchFileBlob(file.id)
          const u = URL.createObjectURL(blob)
          cache.set(file.id, u)
          if (!dead) setUrl(u)
        } catch { /* pas de miniature : on garde l'icône */ }
      })
    }, { rootMargin: '120px' })
    io.observe(ref.current)
    return () => { dead = true; io.disconnect() }
  }, [eligible, url, file.id])

  return (
    <div ref={ref} className="grid place-items-center overflow-hidden rounded-xl" style={{ width: size, height: size }}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} /> : <FileGlyph mime={file.mime_type} name={file.name} url={file.url} size={Math.round(size * 0.7)} />}
    </div>
  )
}
