import { supabase } from './supabase'
import { prepareForUpload } from './compress'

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

export type UploadTarget = { workspaceId?: string; projectId?: string | null; taskId?: string | null; messageId?: string | null; folderId?: string | null }
export type UploadResult = { file: { id: string; name: string; mime_type: string | null; size_bytes: number; folder_id: string | null }; originalSize: number; savedBytes: number }

// Envoie un fichier (les images sont compressées avant l'envoi si l'option est active ; au-delà de la limite, tentative de .zip).
export async function uploadFile(file: File, t: UploadTarget): Promise<UploadResult> {
  const prepared = await prepareForUpload(file, MAX_FILE_MB * 1024 * 1024)
  const f = prepared.file
  if (f.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`« ${file.name} » dépasse ${MAX_FILE_MB} Mo, même compressé. Mets-le sur Google Drive ou Canva, puis utilise « Ajouter un raccourci » dans la page Fichiers.`)
  const form = new FormData()
  form.append('file', f)
  if (t.workspaceId) form.append('workspace_id', t.workspaceId)
  if (t.projectId) form.append('project_id', t.projectId)
  if (t.taskId) form.append('task_id', t.taskId)
  if (t.messageId) form.append('message_id', t.messageId)
  if (t.folderId) form.append('folder_id', t.folderId)
  let r: Response
  try { r = await fetch(base, { method: 'POST', headers: await headers(), body: form }) }
  catch { throw new Error('Connexion perdue pendant l’envoi. Réessaie.') }
  if (!r.ok) throw await failure(r)
  const { file: row } = await r.json()
  return { file: row, originalSize: prepared.originalSize, savedBytes: Math.max(0, prepared.originalSize - f.size) }
}

// Remplace le contenu d'un fichier déjà stocké (compression) : même fichier pour l'appli, nouveau contenu dans le Drive.
export async function replaceFile(id: string, file: File): Promise<void> {
  const form = new FormData()
  form.append('file', file)
  form.append('name', file.name)
  let r: Response
  try { r = await fetch(`${base}?id=${encodeURIComponent(id)}`, { method: 'PUT', headers: await headers(), body: form }) }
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
  if (mime === LINK_MIME) return '🔗'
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

// Un lien se range comme un fichier, mais n'occupe pas de place.
export const LINK_MIME = 'text/uri-list'
export const sizeLabel = (f: { url?: string | null; size_bytes: number }) => (f.url ? 'Lien' : formatSize(f.size_bytes))

// « docs.google.com/… » → « https://docs.google.com/… » ; null si ce n'est pas une adresse web.
export function normalizeLink(raw: string): string | null {
  const t = raw.trim()
  if (!t || /\s/.test(t)) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t)
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') && u.href.length <= 2000 ? u.href : null
  } catch { return null }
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
