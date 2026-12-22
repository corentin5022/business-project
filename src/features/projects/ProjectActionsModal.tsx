import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useLocation } from 'react-router-dom'
import { Archive, Trash2 } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { useFiles } from '../../hooks/useFiles'
import { compressImage, IMAGE_MIN_BYTES, isCompressibleImage } from '../../lib/compress'
import { fetchFileBlob, formatSize, MAX_FILE_MB, replaceFile } from '../../lib/drive'
import { supabase } from '../../lib/supabase'
import { reportError, tryWrite } from '../../lib/write'
import { ghostBtn } from '../../lib/ui'
import Modal from '../../components/ui/Modal'
import type { Project } from '../../lib/types'

export const setArchived = (id: string, archived: boolean) =>
  tryWrite(supabase.from('projects').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', id).select('id').single())

export default function ProjectActionsModal({ project, isAdmin, onClose }: { project: Project; isAdmin: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false) // la suppression reste repliée tant qu'on ne la demande pas
  const [shrink, setShrink] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const uid = useAuth().session!.user.id
  const { data: files = [] } = useFiles({ workspaceId: project.workspace_id })
  // images du projet qu'on a le droit de remplacer et qui valent la peine d'être réduites
  const heavy = files.filter((f) => f.project_id === project.id && !f.url && isCompressibleImage(f.mime_type) && f.size_bytes >= IMAGE_MIN_BYTES && f.size_bytes <= MAX_FILE_MB * 1024 * 1024 && (isAdmin || f.uploaded_by === uid))

  async function compressAll() {
    let failed = 0
    for (const [i, f] of heavy.entries()) {
      setProgress(`Compression ${i + 1} sur ${heavy.length}…`)
      try {
        const c = await compressImage(await fetchFileBlob(f.id), f.name)
        if (c) await replaceFile(f.id, new File([c.blob], c.name, { type: c.type }))
      } catch { failed++ }
    }
    if (failed) reportError(`${failed} image(s) n’ont pas pu être compressées ; elles sont restées telles quelles.`)
  }

  async function archive() {
    setBusy(true)
    const ok = await setArchived(project.id, !project.archived_at)
    if (ok && shrink && !project.archived_at) await compressAll()
    setBusy(false); setProgress(null)
    if (!ok) return
    await qc.invalidateQueries()
    onClose()
  }

  async function remove() {
    if (!sure) return
    setBusy(true)
    // « select » : si les droits refusent, la base ne renvoie aucune ligne et on le signale.
    const ok = await tryWrite(supabase.from('projects').delete().eq('id', project.id).select('id').single())
    setBusy(false)
    if (!ok) return
    onClose()
    if (pathname.startsWith(`/projets/${project.id}`)) nav('/')
    await qc.invalidateQueries()
  }

  return (
    <Modal title={project.name} onClose={() => { if (!busy) onClose() }}>
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-48 flex-1 text-slate-500 dark:text-slate-400">
            {project.archived_at ? 'Revient dans les listes, les rappels reprennent.' : 'Archiver le cache des listes et coupe ses rappels, sans rien supprimer.'}
          </p>
          <button className={ghostBtn + ' inline-flex items-center gap-1.5'} disabled={busy} onClick={() => void archive()}><Archive size={15} /> {project.archived_at ? 'Désarchiver' : 'Archiver'}</button>
        </div>
        {!project.archived_at && heavy.length > 0 && (
          <label className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <input type="checkbox" className="mt-0.5" checked={shrink} disabled={busy} onChange={(e) => setShrink(e.target.checked)} />
            <span>Compresser aussi ses {heavy.length} image(s) ({formatSize(heavy.reduce((n, f) => n + f.size_bytes, 0))}) pour libérer de la place. La qualité baisse un peu, sans retour possible.</span>
          </label>
        )}
        {progress && <p role="status" className="text-xs text-indigo-600 dark:text-indigo-300">{progress}</p>}

        <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
          {!deleting ? (
            <button className="inline-flex items-center gap-1.5 text-red-600 hover:underline dark:text-red-400" onClick={() => setDeleting(true)}><Trash2 size={14} /> Supprimer le projet…</button>
          ) : isAdmin ? (
            <>
              <p className="text-slate-500 dark:text-slate-400">Les tâches et les notes vont dans la <b>Corbeille</b> pendant 30 jours. Les messages du canal du projet sont perdus, et ses fichiers et raccourcis ne seront pas restaurés avec lui.</p>
              <label className="mt-2 flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={sure} onChange={(e) => setSure(e.target.checked)} />
                <span>Je confirme vouloir supprimer le projet « {project.name} ».</span>
              </label>
              <button className="mt-2 rounded-lg bg-red-600 px-3.5 py-2 font-semibold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40" disabled={!sure || busy} onClick={() => void remove()}>Supprimer le projet</button>
            </>
          ) : (
            <p className="text-slate-500 dark:text-slate-400">Seul un administrateur de l’espace peut supprimer un projet.</p>
          )}
        </div>
      </div>
    </Modal>
  )
}
