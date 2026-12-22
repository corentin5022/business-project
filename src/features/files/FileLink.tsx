import { useEffect, useState } from 'react'
import { FileGlyph } from './fileKinds'
import { fetchFileBlob, fileIcon, formatSize, isImage, saveBlob } from '../../lib/drive'
import type { FileChipData } from '../../lib/types'
import Modal from '../../components/ui/Modal'

// Un fichier cliquable : les images s'aperçoivent dans l'appli, les autres fichiers se téléchargent.
export default function FileLink({ file, compact }: { file: FileChipData; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function open() {
    if (busy) return
    setBusy(true); setError(null)
    try {
      const blob = await fetchFileBlob(file.id)
      if (isImage(file.mime_type)) setPreview(URL.createObjectURL(blob))
      else saveBlob(blob, file.name)
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  if (file.url) return (
    <a href={file.url} target="_blank" rel="noopener noreferrer" title={file.url}
      className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-800">
      <FileGlyph mime={file.mime_type} name={file.name} url={file.url} size={20} /><span className="truncate">{file.name}</span>
    </a>
  )

  return (
    <>
      <button type="button" onClick={open} title={isImage(file.mime_type) ? 'Aperçu' : 'Télécharger'}
        className={'inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-sm hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-800 ' + (busy ? 'opacity-60' : '')}>
        <span aria-hidden>{fileIcon(file.mime_type, file.name)}</span>
        <span className="truncate">{file.name}</span>
        {!compact && <span className="shrink-0 text-xs text-slate-400">{formatSize(file.size_bytes)}</span>}
      </button>
      {error && <span role="alert" className="ml-2 text-xs text-red-600 dark:text-red-400">{error}</span>}
      {preview && (
        <Modal title={file.name} wide onClose={() => setPreview(null)}>
          <img src={preview} alt={file.name} className="mx-auto max-h-[70vh] rounded-lg" />
          <div className="mt-3 text-right">
            <button className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
              onClick={async () => saveBlob(await fetchFileBlob(file.id), file.name)}>Télécharger</button>
          </div>
        </Modal>
      )}
    </>
  )
}
