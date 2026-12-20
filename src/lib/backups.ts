import { supabase } from './supabase'

export type BackupInfo = {
  id: string
  created_at: string
  kind: 'auto' | 'manuel' | 'avant_restauration'
  counts: Record<string, number>
}

export async function listBackups(workspaceId: string): Promise<BackupInfo[]> {
  const { data, error } = await supabase
    .from('workspace_backups')
    .select('id, created_at, kind, counts')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as BackupInfo[]
}

export async function backupNow(workspaceId: string): Promise<void> {
  const { error } = await supabase.rpc('backup_now', { ws: workspaceId })
  if (error) throw error
}

export async function downloadBackup(b: BackupInfo, workspaceName: string): Promise<void> {
  const { data, error } = await supabase.from('workspace_backups').select('data').eq('id', b.id).single()
  if (error) throw error
  const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName(workspaceName, b.created_at)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** « Mon équipe » + 2027-01-10T03:00Z → sauvegarde-mon-equipe-2027-01-10.json */
export function backupFileName(workspaceName: string, iso: string): string {
  const slug = workspaceName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'equipe'
  return `sauvegarde-${slug}-${iso.slice(0, 10)}.json`
}

/** Résumé lisible : « 3 projets · 12 tâches · 40 messages ». */
export function backupSummary(counts: Record<string, number>): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
  return [
    plural(counts.projets ?? 0, 'projet', 'projets'),
    plural(counts.taches ?? 0, 'tâche', 'tâches'),
    plural(counts.messages ?? 0, 'message', 'messages'),
    plural(counts.notes ?? 0, 'note', 'notes'),
  ].join(' · ')
}

/** Vrai si la dernière sauvegarde a plus de `days` jours (ou n'existe pas). */
export function backupIsStale(list: Pick<BackupInfo, 'created_at'>[], now = Date.now(), days = 9): boolean {
  if (list.length === 0) return true
  const newest = Math.max(...list.map((b) => Date.parse(b.created_at)))
  return now - newest > days * 86_400_000
}

export type RestoreResult = Record<string, number>

/** dry = true : aperçu (rien n'est modifié). dry = false : restaure vraiment. */
export async function restoreBackup(id: string, dry: boolean): Promise<RestoreResult> {
  const { data, error } = await supabase.rpc('restore_backup', { bid: id, dry })
  if (error) throw error
  return (data ?? {}) as RestoreResult
}

// [singulier, pluriel] — les tables « techniques » (liens entre éléments) ne sont pas listées
const RESTORE_LABELS: Record<string, [string, string]> = {
  projects: ['projet', 'projets'],
  tasks: ['tâche', 'tâches'],
  subtasks: ['sous-tâche', 'sous-tâches'],
  task_comments: ['commentaire', 'commentaires'],
  messages: ['message', 'messages'],
  notes: ['note', 'notes'],
  calendar_events: ['événement', 'événements'],
  file_folders: ['dossier de fichiers', 'dossiers de fichiers'],
  canva_links: ['design Canva', 'designs Canva'],
  channels: ['canal', 'canaux'],
}

/** « 1 projet, 3 tâches, 12 messages » — ou null s'il n'y a rien de visible à récupérer. */
export function restoreSummary(res: RestoreResult): string | null {
  const parts = Object.entries(RESTORE_LABELS)
    .filter(([k]) => (res[k] ?? 0) > 0)
    .map(([k, [one, many]]) => `${res[k]} ${res[k] > 1 ? many : one}`)
  return parts.length ? parts.join(', ') : null
}

export const restoreIsEmpty = (res: RestoreResult) => Object.values(res).every((n) => !n)
