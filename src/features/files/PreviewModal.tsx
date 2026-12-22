import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import Modal from '../../components/ui/Modal'
import { fetchFileBlob, formatSize, saveBlob } from '../../lib/drive'
import type { FileRow } from '../../lib/types'
import { kindOf } from './fileKinds'

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; blob: Blob; url: string; text?: string }

// Aperçu dans l'appli : images, PDF, vidéo, audio, texte. Pour le reste : téléchargement.
export default function PreviewModal({ file, onClose }: { file: FileRow; onClose: () => void }) {
  const [s, setS] = useState<State>({ status: 'loading' })
  const kind = kindOf(file.mime_type, file.name)

  useEffect(() => {
    if (file.url) return // un lien : rien à télécharger
    let dead = false
    let url: string | null = null
    fetchFileBlob(file.id).then(async (blob) => {
      if (dead) return
      url = URL.createObjectURL(blob)
      const text = kind === 'text' && blob.size <= 300_000 ? await blob.text() : undefined
      if (!dead) setS({ status: 'ready', blob, url, text })
    }).catch((e) => { if (!dead) setS({ status: 'error', message: (e as Error).message }) })
    return () => { dead = true; if (url) URL.revokeObjectURL(url) }
  }, [file.id, file.url, kind])

  if (file.url) return (
    <Modal title={file.name} onClose={onClose}>
      <p className="break-all text-sm text-slate-500 dark:text-slate-400">{file.url}</p>
      <a href={file.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-500">Ouvrir le lien</a>
    </Modal>
  )

  return (
    <Modal title={file.name} wide onClose={onClose}>
      {s.status === 'loading' && <p className="py-10 text-center text-sm text-slate-400">Chargement de l’aperçu…</p>}
      {s.status === 'error' && <p role="alert" className="py-6 text-center text-sm text-red-600 dark:text-red-400">{s.message}</p>}
      {s.status === 'ready' && (
        <>
          {kind === 'image' && <img src={s.url} alt={file.name} className="mx-auto max-h-[68vh] rounded-lg" />}
          {kind === 'pdf' && <iframe src={s.url} title={file.name} className="h-[68vh] w-full rounded-lg border border-slate-200 dark:border-slate-700" />}
          {kind === 'video' && <video src={s.url} controls className="mx-auto max-h-[68vh] rounded-lg" />}
          {kind === 'audio' && <audio src={s.url} controls className="mx-auto w-full" />}
          {s.text !== undefined && <pre className="max-h-[68vh] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-xs dark:bg-slate-900">{s.text}</pre>}
          {!['image', 'pdf', 'video', 'audio'].includes(kind) && s.text === undefined && (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Pas d’aperçu pour ce type de fichier ({formatSize(file.size_bytes)}).</p>
          )}
          <div className="mt-3 text-right">
            <button className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline dark:text-indigo-300" onClick={() => saveBlob(s.blob, file.name)}>
              <Download size={15} /> Télécharger
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
