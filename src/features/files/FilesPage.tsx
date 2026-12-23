import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useFiles } from '../../hooks/useFiles'
import { useFolders } from '../../hooks/useFolders'
import { compressImage, compressionEnabled, isCompressibleImage, setCompressionEnabled, zipBlob } from '../../lib/compress'
import { deleteFile, fetchFileBlob, formatSize, getDriveQuota, LINK_MIME, replaceFile, saveBlob, uploadFile } from '../../lib/drive'
import { frenchError } from '../../lib/errors'
import type { FileRow, Profile } from '../../lib/types'
import { useAuth } from '../auth/AuthProvider'
import ExplorerView, { type ExplorerActions } from './ExplorerView'
import StorageOptimizer from './StorageOptimizer'
import FileLink from './FileLink'
import { FreshPanel, useIsNew } from '../../components/Fresh'

// Page « Fichiers » : un explorateur façon Windows (dossiers, icônes/liste, aperçu, compression).
export default function FilesPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: members } = useMembers(ws)
  const { data: projects = [] } = useProjects(ws, { all: true })
  const { data: files = [] } = useFiles({ workspaceId: ws })
  const { data: folders = [] } = useFolders(ws)
  const quota = useQuery({ queryKey: ['drive-quota'], queryFn: getDriveQuota, staleTime: 60_000, retry: false })
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const isAdmin = info.role === 'admin'
  const isFresh = useIsNew('fichiers')

  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [optimizing, setOptimizing] = useState(false)
  const [compress, setCompress] = useState(compressionEnabled())

  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 9000); return () => clearTimeout(t) }, [notice])
  const fail = (e: unknown) => { setError(frenchError((e as Error).message)); setTimeout(() => setError(null), 9000) }
  const refresh = useCallback(async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['files'] }), qc.invalidateQueries({ queryKey: ['folders'] }), qc.invalidateQueries({ queryKey: ['drive-quota'] })])
  }, [qc])
  const run = async (fn: () => Promise<void>) => { setError(null); try { await fn() } catch (e) { fail(e) } }

  const actions: ExplorerActions = {
    upload: (list, loc) => run(async () => {
      if (loc.area !== 'general' && loc.area !== 'project') return
      const target = loc.area === 'general' ? { workspaceId: ws, projectId: null, folderId: loc.folderId } : { projectId: loc.projectId, folderId: loc.folderId }
      let saved = 0, done = 0
      try {
        for (const [i, f] of list.entries()) {
          setBusy(`Envoi de « ${f.name} » (${i + 1}/${list.length})…`)
          const r = await uploadFile(f, target)
          saved += r.savedBytes; done++
        }
      } finally { setBusy(null); await refresh() }
      setNotice(`${done} fichier${done > 1 ? 's' : ''} envoyé${done > 1 ? 's' : ''}${saved > 0 ? ` · compression : −${formatSize(saved)}` : ''}.`)
    }),
    addLink: (name, url, loc) => run(async () => {
      if (loc.area !== 'general' && loc.area !== 'project') return
      const { error: e } = await supabase.from('files').insert({ workspace_id: ws, project_id: loc.area === 'project' ? loc.projectId : null, folder_id: loc.folderId, name, url, mime_type: LINK_MIME, uploaded_by: uid })
      if (e) throw e
      await refresh()
      setNotice(`Raccourci « ${name} » ajouté.`)
    }),
    newFolder: (name, loc) => run(async () => {
      if (loc.area !== 'general' && loc.area !== 'project') return
      const { error: e } = await supabase.from('file_folders').insert({ workspace_id: ws, project_id: loc.area === 'project' ? loc.projectId : null, parent_id: loc.folderId, name, created_by: uid })
      if (e) throw e
      await refresh()
    }),
    renameFolder: (id, name) => run(async () => { const { error: e } = await supabase.from('file_folders').update({ name }).eq('id', id); if (e) throw e; await refresh() }),
    deleteFolder: (id) => run(async () => { const { error: e } = await supabase.from('file_folders').delete().eq('id', id); if (e) throw e; await refresh() }),
    moveFiles: (ids, folderId) => run(async () => {
      const { error: e } = await supabase.from('files').update({ folder_id: folderId }).in('id', ids)
      if (e) throw e
      await refresh()
      setNotice(`${ids.length} fichier${ids.length > 1 ? 's' : ''} déplacé${ids.length > 1 ? 's' : ''}.`)
    }),
    renameFile: (id, name) => run(async () => { const { error: e } = await supabase.from('files').update({ name }).eq('id', id); if (e) throw e; await refresh() }),
    removeFiles: (ids) => run(async () => {
      const onlyLinks = ids.every((id) => files.find((f) => f.id === id)?.url)
      const question = onlyLinks
        ? (ids.length === 1 ? 'Retirer ce lien ?' : `Retirer ces ${ids.length} liens ?`)
        : ids.length === 1 ? 'Supprimer ce fichier ? Il ira dans la corbeille du Drive du groupe.' : `Supprimer ces ${ids.length} éléments ? Les fichiers iront dans la corbeille du Drive du groupe.`
      if (!confirm(question)) return
      try { for (const id of ids) await deleteFile(id) } finally { await refresh() }
    }),
    compressFile: (f: FileRow) => run(async () => {
      setBusy(`Compression de « ${f.name} »…`)
      try {
        const blob = await fetchFileBlob(f.id)
        const image = isCompressibleImage(f.mime_type)
        const c = image ? await compressImage(blob, f.name) : await zipBlob(blob, f.name)
        if (!c) { setNotice(image ? 'Ce fichier est déjà bien optimisé : le gain serait inférieur à 10 %.' : 'Ce type de fichier est déjà compressé : le gain serait inférieur à 10 %.'); return }
        if (!image && !confirm(`Remplacer « ${f.name} » par une archive .zip (${formatSize(c.blob.size)} au lieu de ${formatSize(f.size_bytes)}) ? Il faudra la décompresser pour l’ouvrir.`)) return
        await replaceFile(f.id, new File([c.blob], c.name, { type: c.type }))
        setNotice(`« ${f.name} » : ${formatSize(f.size_bytes)} → ${formatSize(c.blob.size)} (−${formatSize(f.size_bytes - c.blob.size)}).`)
      } finally { setBusy(null); await refresh() }
    }),
    download: (f) => run(async () => { saveBlob(await fetchFileBlob(f.id), f.name) }),
    optimize: () => setOptimizing(true),
  }

  const canEdit = useCallback((f: FileRow) => f.uploaded_by === uid || isAdmin, [uid, isAdmin])

  return (
    <div className="max-w-7xl">
      <div className="mb-3 flex flex-wrap items-end gap-x-4 gap-y-1">
        <div>
          <h1 className="text-2xl font-semibold">Fichiers</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tout est rangé dans le Google Drive du groupe, dossier « Business Project ».</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm sm:ml-auto text-slate-600 dark:text-slate-300" title="Les images lourdes sont réduites avant l’envoi (2560 px max). Les fichiers de plus de 20 Mo sont proposés en .zip.">
          <input type="checkbox" checked={compress} onChange={(e) => { setCompress(e.target.checked); setCompressionEnabled(e.target.checked) }} />
          Compresser les images à l’envoi
        </label>
      </div>
      <FreshPanel title="Nouveaux fichiers" items={files.filter((f) => !f.message_id && isFresh(f.created_at, f.uploaded_by)).map((f) => ({ id: f.id, content: (
        <span className="flex flex-wrap items-center gap-2"><FileLink file={f} /><span className="text-xs text-slate-500">{(f.uploaded_by && people.get(f.uploaded_by)?.first_name) || 'Quelqu’un'} · {projects.find((p) => p.id === f.project_id)?.name ?? 'Général'}</span></span>
      ) }))} />
      <ExplorerView projects={projects} folders={folders} files={files} people={people} uid={uid} isAdmin={isAdmin} quota={quota.data} actions={actions} busy={busy} notice={notice} error={error} />
      {optimizing && <StorageOptimizer files={files} canEdit={canEdit} onClose={() => setOptimizing(false)} />}
    </div>
  )
}
