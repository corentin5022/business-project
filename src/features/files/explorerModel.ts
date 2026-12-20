import type { FileRow, FolderRow, Project } from '../../lib/types'
import { kindOf, KIND_META } from './fileKinds'

// Où l'on se trouve dans l'explorateur.
export type Loc =
  | { area: 'root' }
  | { area: 'general'; folderId: string | null }
  | { area: 'project'; projectId: string; folderId: string | null; tasks?: boolean }
  | { area: 'chat' }

export const ROOT: Loc = { area: 'root' }
export const sameLoc = (a: Loc, b: Loc) => JSON.stringify(a) === JSON.stringify(b)

// Un fichier « rangeable » est posé directement sur un projet ou sur le Général (ni tâche, ni message).
export const isShelf = (f: FileRow) => !f.task_id && !f.message_id

export function listLocation(loc: Loc, files: FileRow[], folders: FolderRow[]) {
  if (loc.area === 'root') return { folders: [], files: [] as FileRow[], taskFiles: 0 }
  if (loc.area === 'chat') return { folders: [], files: files.filter((f) => f.message_id), taskFiles: 0 }
  if (loc.area === 'project' && loc.tasks) return { folders: [], files: files.filter((f) => f.project_id === loc.projectId && f.task_id && !f.message_id), taskFiles: 0 }
  const pid = loc.area === 'project' ? loc.projectId : null
  const fid = loc.folderId
  return {
    folders: folders.filter((f) => (f.project_id ?? null) === pid && (f.parent_id ?? null) === fid),
    files: files.filter((f) => isShelf(f) && (f.project_id ?? null) === pid && (f.folder_id ?? null) === fid),
    taskFiles: loc.area === 'project' && fid === null ? files.filter((f) => f.project_id === pid && f.task_id && !f.message_id).length : 0,
  }
}

export type Crumb = { label: string; loc: Loc }
export function breadcrumb(loc: Loc, folders: FolderRow[], projects: Project[]): Crumb[] {
  const out: Crumb[] = [{ label: 'Fichiers', loc: ROOT }]
  if (loc.area === 'root') return out
  if (loc.area === 'chat') return [...out, { label: 'Pièces jointes du chat', loc }]
  const byId = new Map(folders.map((f) => [f.id, f]))
  if (loc.area === 'general') out.push({ label: 'Général', loc: { area: 'general', folderId: null } })
  else out.push({ label: projects.find((p) => p.id === loc.projectId)?.name ?? 'Projet', loc: { area: 'project', projectId: loc.projectId, folderId: null } })
  if (loc.area === 'project' && loc.tasks) return [...out, { label: 'Pièces jointes des tâches', loc }]
  const chain: FolderRow[] = []
  for (let id = loc.folderId, n = 0; id && n < 20; n++) { const f = byId.get(id); if (!f) break; chain.unshift(f); id = f.parent_id }
  for (const f of chain) out.push({ label: f.name, loc: loc.area === 'general' ? { area: 'general', folderId: f.id } : { area: 'project', projectId: loc.projectId, folderId: f.id } })
  return out
}

// Le dossier de destination doit être dans le même projet (ou le Général) que le fichier.
export const canMoveTo = (f: FileRow, projectId: string | null) => isShelf(f) && (f.project_id ?? null) === projectId

export type SortKey = 'name' | 'date' | 'size' | 'type'
export function sortFiles(list: FileRow[], key: SortKey, asc: boolean): FileRow[] {
  const dir = asc ? 1 : -1
  const type = (f: FileRow) => KIND_META[kindOf(f.mime_type, f.name)].label
  return [...list].sort((a, b) => {
    let c = 0
    if (key === 'name') c = a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' })
    else if (key === 'date') c = a.created_at.localeCompare(b.created_at)
    else if (key === 'size') c = a.size_bytes - b.size_bytes
    else c = type(a).localeCompare(type(b), 'fr') || a.name.localeCompare(b.name, 'fr')
    return c * dir
  })
}

// Ids de tous les sous-dossiers d'un dossier (pour compter ou supprimer).
export function descendants(id: string, folders: FolderRow[]): string[] {
  const out: string[] = []
  const walk = (p: string) => { for (const f of folders) if (f.parent_id === p) { out.push(f.id); walk(f.id) } }
  walk(id)
  return out
}
