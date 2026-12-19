import { supabase } from './supabase'

// L'appli ne parle jamais à Google : tout passe par l'Edge Function « drive » (qui vérifie les droits).
const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/drive`
export const MAX_FILE_MB = 20

async function headers(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  return {
    authorization: `Bearer ${data.session?.access_token ?? ''}`,
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
  }
}

async function failure(r: Response): Promise<Error> {
  let msg = `Erreur ${r.status}`
  try { msg = (await r.json()).error ?? msg } catch { /* réponse non JSON */ }
  return new Error(msg)
}

export type UploadTarget = { workspaceId?: string; projectId?: string | null; taskId?: string | null; messageId?: string | null }

export async function uploadFile(file: File, t: UploadTarget): Promise<void> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`« ${file.name} » dépasse ${MAX_FILE_MB} Mo.`)
  const f = new FormData()
  f.append('file', file)
  if (t.workspaceId) f.append('workspace_id', t.workspaceId)
  if (t.projectId) f.append('project_id', t.projectId)
  if (t.taskId) f.append('task_id', t.taskId)
  if (t.messageId) f.append('message_id', t.messageId)
  let r: Response
  try { r = await fetch(base, { method: 'POST', headers: await headers(), body: f }) }
  catch { throw new Error('Connexion perdue pendant l’envoi. Réessaie.') }
  if (!r.ok) throw await failure(r)
}

export async function fetchFileBlob(id: string): Promise<Blob> {
  const r = await fetch(`${base}?id=${encodeURIComponent(id)}`, { headers: await headers() })
  if (!r.ok) throw await failure(r)
  return r.blob()
}

export async function deleteFile(id: string): Promise<void> {
  const r = await fetch(`${base}?id=${encodeURIComponent(id)}`, { method: 'DELETE', headers: await headers() })
  if (!r.ok) throw await failure(r)
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const isImage = (mime: string | null) => !!mime && /^image\/(png|jpe?g|gif|webp|svg\+xml)$/.test(mime)

export function formatSize(n: number): string {
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} Ko`
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
  return `${(n / 1024 ** 3).toFixed(1).replace('.', ',')} Go`
}

export function fileIcon(mime: string | null, name: string): string {
  const n = name.toLowerCase()
  if (isImage(mime)) return '🖼️'
  if (mime === 'application/pdf' || n.endsWith('.pdf')) return '📕'
  if (/\.(docx?|odt|rtf)$/.test(n)) return '📘'
  if (/\.(xlsx?|csv|ods)$/.test(n)) return '📗'
  if (/\.(pptx?|odp|key)$/.test(n)) return '📙'
  if (/\.(zip|rar|7z|tar|gz)$/.test(n)) return '🗜️'
  if (mime?.startsWith('video/')) return '🎞️'
  if (mime?.startsWith('audio/')) return '🎵'
  return '📄'
}

export type DriveQuota = { used: number; limit: number | null }
export async function getDriveQuota(): Promise<DriveQuota> {
  const r = await fetch(`${base}?action=quota`, { headers: await headers() })
  if (!r.ok) throw await failure(r)
  return r.json()
}

export type ExportResult = {
  folder_name: string
  folder_url: string
  counts: { projets: number; taches: number; messages: number; notes: number; fichiers: number }
}
export async function exportWorkspace(workspaceId: string): Promise<ExportResult> {
  let r: Response
  try {
    r = await fetch(`${base}?action=export`, {
      method: 'POST', headers: { ...(await headers()), 'content-type': 'application/json' }, body: JSON.stringify({ workspace_id: workspaceId }),
    })
  } catch { throw new Error('Connexion perdue pendant l’export. Réessaie.') }
  if (!r.ok) throw await failure(r)
  return r.json()
}
