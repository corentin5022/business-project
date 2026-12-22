import { useRef, useState, type DragEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useFiles } from '../../hooks/useFiles'
import { deleteFile, MAX_FILE_MB, uploadFile } from '../../lib/drive'
import { formatDateTime } from '../../lib/dates'
import { frenchError } from '../../lib/errors'
import type { Profile } from '../../lib/types'
import { ghostBtn } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'
import FileLink from './FileLink'

// Dépôt + liste de fichiers pour un projet, une tâche ou l'espace entier (« Général »).
export default function FilesPanel({ workspaceId, projectId, taskId, people, isAdmin, compact }: {
  workspaceId: string
  projectId?: string
  taskId?: string
  people: Map<string, Profile>
  isAdmin: boolean
  compact?: boolean
}) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: files = [], isLoading } = useFiles(taskId ? { taskId } : projectId ? { projectId } : { workspaceId, generalOnly: true })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')

  async function upload(list: FileList | File[]) {
    setError(null)
    for (const f of Array.from(list)) {
      setBusy(f.name)
      try { await uploadFile(f, { workspaceId, projectId: projectId ?? null, taskId: taskId ?? null }) }
      catch (e) { setError((e as Error).message); break }
    }
    setBusy(null)
    await qc.invalidateQueries({ queryKey: ['files'] })
  }

  async function remove(id: string, name: string, isLink: boolean) {
    if (!confirm(isLink ? `Retirer le lien « ${name} » ?` : `Supprimer « ${name} » ? Le fichier ira dans la corbeille du Drive du groupe.`)) return
    try { await deleteFile(id); await qc.invalidateQueries({ queryKey: ['files'] }) }
    catch (e) { setError(frenchError((e as Error).message)) }
  }

  const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void upload(e.dataTransfer.files) }
  const shown = files.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div>
      <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}
        className={'rounded-xl border-2 border-dashed p-4 text-center text-sm ' + (over ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950' : 'border-slate-300 dark:border-slate-600')}>
        <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = '' }} />
        {busy
          ? <p>Envoi de « {busy} » vers le Drive…</p>
          : <p>Glisse des fichiers ici ou <button type="button" className="text-indigo-600 underline dark:text-indigo-400" onClick={() => input.current?.click()}>choisis-les</button>
              <span className="text-slate-400"> · {MAX_FILE_MB} Mo max chacun, images compressées automatiquement</span></p>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {!compact && files.length > 5 && (
        <input className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          placeholder="Chercher un fichier…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Chercher un fichier" />
      )}
      {isLoading && <p className="mt-3 text-sm text-slate-400">Chargement…</p>}
      {!isLoading && files.length === 0 && <p className="mt-3 text-sm text-slate-400">Aucun fichier pour l'instant.</p>}
      <ul className="mt-3 flex flex-col gap-2">
        {shown.map((f) => {
          const who = f.uploaded_by ? people.get(f.uploaded_by)?.first_name : null
          return (
            <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <FileLink file={f} compact={compact} />
              <span className="text-xs text-slate-400">{who ?? 'Quelqu’un'} · {formatDateTime(f.created_at)}</span>
              {(f.uploaded_by === uid || isAdmin) && (
                <button className={ghostBtn + ' ml-auto !px-2 !py-1 text-xs !text-red-600'} onClick={() => remove(f.id, f.name, !!f.url)} aria-label={`Supprimer ${f.name}`}>Supprimer</button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
