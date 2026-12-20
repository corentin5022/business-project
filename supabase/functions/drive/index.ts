// Edge Function « drive » : dépose, télécharge et supprime les fichiers dans le Google Drive du groupe.
//   POST (multipart) : file + project_id? task_id? message_id? workspace_id?  -> dépose un fichier
//   GET  ?id=<files.id>                                                       -> télécharge un fichier
//   DELETE ?id=<files.id>                                                     -> met à la corbeille Drive + supprime la ligne
// L'appli ne parle JAMAIS à Google : elle envoie son jeton de connexion Supabase, la fonction vérifie
// les droits (via les règles RLS de l'utilisateur) puis agit avec le compte Google du groupe.
//   PUT  ?id=<files.id> (multipart: file, name?)                              -> remplace le contenu (compression) en gardant le même fichier dans l'appli
//   GET  ?action=quota                                                        -> espace Drive utilisé / disponible
//   POST ?action=export (JSON {workspace_id})                                 -> (admin) archive JSON + CSV dans « Business Project / Exports »
// Secrets : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
// (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.)
import { createClient } from 'npm:@supabase/supabase-js@2'

const MAX_BYTES = 20 * 1024 * 1024
const ROOT_NAME = 'Business Project'

const URL_ = Deno.env.get('SUPABASE_URL')!
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'content-type, content-length, x-file-name',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

// ---------- Google ----------
let cached: { token: string; exp: number } | null = null
async function googleToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID') ?? '',
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',
      refresh_token: Deno.env.get('GOOGLE_REFRESH_TOKEN') ?? '',
      grant_type: 'refresh_token',
    }),
  })
  const t = await r.json()
  if (!t.access_token) throw new Error('Connexion Google impossible : ' + (t.error_description || t.error || 'secrets manquants'))
  cached = { token: t.access_token, exp: Date.now() + (t.expires_in ?? 3600) * 1000 }
  return cached.token
}
async function g(path: string, init: RequestInit = {}, upload = false) {
  const base = upload ? 'https://www.googleapis.com/upload/drive/v3' : 'https://www.googleapis.com/drive/v3'
  return fetch(base + path, { ...init, headers: { ...(init.headers ?? {}), authorization: 'Bearer ' + (await googleToken()) } })
}

async function createFolder(name: string, parent?: string): Promise<string> {
  const r = await g('/files?fields=id', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}) }),
  })
  const d = await r.json()
  if (!d.id) throw new Error('Création du dossier Drive impossible : ' + (d.error?.message ?? r.status))
  return d.id
}
// Retourne l'id du dossier Drive pour une clé, en le créant au besoin (et en le recréant s'il a été supprimé).
async function folder(key: string, name: string, parentKey?: string, parentName?: string): Promise<string> {
  const { data } = await admin.from('drive_folders').select('drive_id').eq('key', key).maybeSingle()
  if (data) {
    const ok = await g(`/files/${data.drive_id}?fields=id,trashed`)
    const meta = ok.ok ? await ok.json() : null
    if (meta && !meta.trashed) return data.drive_id
    await admin.from('drive_folders').delete().eq('key', key)
  }
  const parent = parentKey ? await folder(parentKey, parentName ?? ROOT_NAME) : undefined
  const id = await createFolder(name, parent)
  await admin.from('drive_folders').upsert({ key, drive_id: id })
  return id
}

// Met à la corbeille les fichiers dont la ligne a disparu (suppression en cascade). Silencieux en cas d'échec.
async function purgeQueue() {
  const { data } = await admin.from('drive_trash_queue').select('drive_file_id').limit(10)
  for (const row of data ?? []) {
    const r = await g(`/files/${row.drive_file_id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) })
    if (r.ok || r.status === 404) await admin.from('drive_trash_queue').delete().eq('drive_file_id', row.drive_file_id)
  }
}

// ---------- Export des données ----------
async function fetchAll(table: string, build: (q: any) => any = (q) => q): Promise<any[]> {
  const out: any[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(admin.from(table).select('*')).range(from, from + 999)
    if (error) throw new Error(table + ' : ' + error.message)
    out.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return out
}
const chunks = <T,>(a: T[], n = 200) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
async function fetchIn(table: string, col: string, ids: string[]): Promise<any[]> {
  const out: any[] = []
  for (const c of chunks(ids)) out.push(...(await fetchAll(table, (q) => q.in(col, c))))
  return out
}
// CSV à la française : séparateur « ; » et BOM pour qu'Excel affiche bien les accents.
function csv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: unknown) => { const t = v == null ? '' : String(v); return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t }
  return '\ufeff' + [headers, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}
async function uploadText(name: string, mime: string, content: string, parent: string) {
  const boundary = 'bp' + crypto.randomUUID().replace(/-/g, '')
  const body = `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${boundary}\r\ncontent-type: ${mime}; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`
  const r = await g('/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body: new TextEncoder().encode(body) }, true)
  const d = await r.json()
  if (!d.id) throw new Error('Envoi de ' + name + ' vers Drive impossible : ' + (d.error?.message ?? r.status))
}

async function runExport(workspaceId: string) {
  const { data: ws } = await admin.from('workspaces').select('name').eq('id', workspaceId).single()
  const members = await fetchAll('workspace_members', (q) => q.eq('workspace_id', workspaceId))
  const profiles = members.length ? await fetchIn('profiles', 'id', members.map((m) => m.user_id)) : []
  const who = new Map<string, string>(profiles.map((p) => [p.id, `${p.first_name} ${p.last_name}`.trim()]))
  const name = (id: string | null) => (id ? who.get(id) ?? '' : '')

  const projects = await fetchAll('projects', (q) => q.eq('workspace_id', workspaceId))
  const pIds = projects.map((p) => p.id)
  const pName = new Map<string, string>(projects.map((p) => [p.id, p.name]))
  const tasks = pIds.length ? await fetchIn('tasks', 'project_id', pIds) : []
  const tIds = tasks.map((t) => t.id)
  const [assignees, subtasks, comments, history, deps] = await Promise.all(
    ['task_assignees', 'subtasks', 'task_comments', 'task_deadline_history', 'task_dependencies'].map((t) => (tIds.length ? fetchIn(t, 'task_id', tIds) : Promise.resolve([]))))
  const channels = await fetchAll('channels', (q) => q.eq('workspace_id', workspaceId))
  const cName = new Map<string, string>(channels.map((c) => [c.id, c.name]))
  const messages = channels.length ? await fetchIn('messages', 'channel_id', channels.map((c) => c.id)) : []
  const reactions = messages.length ? await fetchIn('message_reactions', 'message_id', messages.map((m) => m.id)) : []
  const notes = (await fetchAll('notes', (q) => q.eq('workspace_id', workspaceId))).map(({ ydoc: _y, fts: _f, ...n }) => n)
  const canva = (await fetchAll('canva_links', (q) => q.eq('workspace_id', workspaceId))).map(({ fts: _f, ...c }) => c)
  const files = (await fetchAll('files', (q) => q.eq('workspace_id', workspaceId))).map(({ fts: _f, ...x }) => x)
  const fileFolders = await fetchAll('file_folders', (q) => q.eq('workspace_id', workspaceId))

  const stamp = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(/:\d\d$/, '').replace(' ', '_').replace(':', 'h')
  const exports = await folder('exports', 'Exports', 'root', ROOT_NAME)
  const dir = await createFolder('Export ' + stamp, exports)

  const tTitle = new Map<string, string>(tasks.map((t) => [t.id, t.title]))
  const data = {
    exported_at: new Date().toISOString(), workspace: ws?.name,
    members: members.map((m) => ({ ...m, name: name(m.user_id) })),
    projects, tasks: tasks.map(({ fts: _f, ...t }) => ({
      ...t, assignees: assignees.filter((a) => a.task_id === t.id).map((a) => name(a.user_id)),
      subtasks: subtasks.filter((x) => x.task_id === t.id),
      comments: comments.filter((x) => x.task_id === t.id).map((c) => ({ ...c, author: name(c.author_id) })),
      deadline_history: history.filter((x) => x.task_id === t.id).map((h) => ({ ...h, changed_by_name: name(h.changed_by) })),
      depends_on: deps.filter((d) => d.task_id === t.id).map((d) => tTitle.get(d.depends_on_task_id) ?? d.depends_on_task_id),
    })),
    channels, messages: messages.map(({ fts: _f, ...m }) => ({ ...m, author: name(m.author_id), reactions: reactions.filter((r) => r.message_id === m.id) })),
    notes, canva_links: canva, files, file_folders: fileFolders,
  }
  await uploadText('export.json', 'application/json', JSON.stringify(data, null, 2), dir)
  await uploadText('taches.csv', 'text/csv', csv(
    ['Projet', 'Titre', 'Description', 'Statut', 'Priorité', 'Début', 'Échéance', 'Responsables', 'Sous-tâches faites', 'Sous-tâches', 'Créée par', 'Créée le'],
    data.tasks.map((t) => [pName.get(t.project_id), t.title, t.description, t.status, t.priority, t.start_date, t.due_at, t.assignees.join(', '),
      t.subtasks.filter((x: any) => x.done).length, t.subtasks.length, name(t.created_by), t.created_at])), dir)
  await uploadText('messages.csv', 'text/csv', csv(
    ['Canal', 'Auteur', 'Date', 'Message', 'Réponse à un message', 'Tâche liée'],
    messages.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((m) => [cName.get(m.channel_id), name(m.author_id), m.created_at, m.body, m.parent_id ? 'oui' : '', m.task_id ? tTitle.get(m.task_id) ?? '' : ''])), dir)
  await uploadText('notes.csv', 'text/csv', csv(
    ['Projet', 'Titre', 'Créée par', 'Modifiée le', 'Contenu'],
    notes.map((n) => [n.project_id ? pName.get(n.project_id) : 'Général', n.title, name(n.created_by), n.updated_at, n.text_content])), dir)
  return {
    folder_name: 'Export ' + stamp, folder_url: 'https://drive.google.com/drive/folders/' + dir,
    counts: { projets: projects.length, taches: tasks.length, messages: messages.length, notes: notes.length, fichiers: files.length },
  }
}

// Envoie un fichier dans un dossier Drive (multipart/related). Retourne l'id Drive, ou une réponse d'erreur.
async function sendToDrive(file: File, mime: string, parent: string): Promise<string | Response> {
  const boundary = 'bp' + crypto.randomUUID().replace(/-/g, '')
  const enc = new TextEncoder()
  const head = enc.encode(`--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: file.name, parents: [parent] })}\r\n--${boundary}\r\ncontent-type: ${mime}\r\n\r\n`)
  const tail = enc.encode(`\r\n--${boundary}--`)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const body = new Uint8Array(head.length + bytes.length + tail.length)
  body.set(head, 0); body.set(bytes, head.length); body.set(tail, head.length + bytes.length)
  const up = await g('/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body,
  }, true)
  const d = await up.json()
  if (!d.id) return json({ error: 'Envoi vers Google Drive impossible : ' + (d.error?.message ?? up.status) }, 502)
  return d.id as string
}
// Dossier Drive d'un projet (ou « Général »).
async function driveParent(projectId: string | null): Promise<string> {
  if (projectId) {
    const { data: p } = await admin.from('projects').select('name').eq('id', projectId).single()
    return folder('project:' + projectId, (p?.name ?? 'Projet').replace(/[\\/]/g, '-'), 'root', ROOT_NAME)
  }
  return folder('general', 'Général', 'root', ROOT_NAME)
}

// ---------- Requête ----------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const auth = req.headers.get('authorization') ?? ''
    const me = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false }, global: { headers: { Authorization: auth } },
    })
    const { data: u } = await me.auth.getUser(auth.replace(/^Bearer /i, ''))
    if (!u?.user) return json({ error: 'Connexion requise.' }, 401)
    const uid = u.user.id
    const url = new URL(req.url)

    // ----- espace Drive -----
    if (req.method === 'GET' && url.searchParams.get('action') === 'quota') {
      const r = await g('/about?fields=storageQuota')
      const q = (await r.json()).storageQuota
      if (!q) return json({ error: 'Quota Drive indisponible.' }, 502)
      return json({ used: Number(q.usage), limit: q.limit ? Number(q.limit) : null })
    }

    // ----- export (administrateur) -----
    if (req.method === 'POST' && url.searchParams.get('action') === 'export') {
      const { workspace_id } = await req.json().catch(() => ({}))
      const { data: m } = await me.from('workspace_members').select('role').eq('workspace_id', workspace_id ?? '').eq('user_id', uid).maybeSingle()
      if (m?.role !== 'admin') return json({ error: 'Seul un administrateur peut exporter les données.' }, 403)
      return json(await runExport(workspace_id))
    }

    // ----- téléchargement -----
    if (req.method === 'GET') {
      const { data: f } = await me.from('files').select('name, mime_type, drive_file_id').eq('id', url.searchParams.get('id') ?? '').maybeSingle()
      if (!f) return json({ error: 'Fichier introuvable.' }, 404)
      const r = await g(`/files/${f.drive_file_id}?alt=media`)
      if (!r.ok) return json({ error: 'Le fichier n\'est plus disponible dans le Drive.' }, 404)
      return new Response(r.body, {
        headers: { ...cors, 'content-type': f.mime_type || 'application/octet-stream', 'x-file-name': encodeURIComponent(f.name) },
      })
    }

    // ----- suppression -----
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? ''
      const { data: f } = await me.from('files').select('id, workspace_id, uploaded_by, message_id').eq('id', id).maybeSingle()
      if (!f) return json({ error: 'Fichier introuvable.' }, 404)
      let allowed = f.uploaded_by === uid
      if (!allowed) {
        const { data: m } = await me.from('workspace_members').select('role').eq('workspace_id', f.workspace_id).eq('user_id', uid).maybeSingle()
        allowed = m?.role === 'admin'
      }
      if (!allowed) return json({ error: 'Seul l\'auteur du fichier ou un administrateur peut le supprimer.' }, 403)
      const { error } = await admin.from('files').delete().eq('id', id) // le déclencheur met le fichier Drive en file d'attente
      if (error) return json({ error: error.message }, 500)
      await purgeQueue()
      return json({ ok: true })
    }

    // ----- remplacement du contenu (compression) -----
    if (req.method === 'PUT') {
      const id = url.searchParams.get('id') ?? ''
      const { data: f } = await me.from('files').select('id, workspace_id, project_id, uploaded_by, drive_file_id').eq('id', id).maybeSingle()
      if (!f) return json({ error: 'Fichier introuvable.' }, 404)
      let allowed = f.uploaded_by === uid
      if (!allowed) {
        const { data: m } = await me.from('workspace_members').select('role').eq('workspace_id', f.workspace_id).eq('user_id', uid).maybeSingle()
        allowed = m?.role === 'admin'
      }
      if (!allowed) return json({ error: 'Seul l\'auteur du fichier ou un administrateur peut le remplacer.' }, 403)
      const form = await req.formData()
      const file = form.get('file')
      if (!(file instanceof File)) return json({ error: 'Aucun fichier reçu.' }, 400)
      if (file.size > MAX_BYTES) return json({ error: `Fichier trop gros (maximum ${MAX_BYTES / 1024 / 1024} Mo).` }, 413)
      if (file.size === 0) return json({ error: 'Le fichier est vide.' }, 400)
      const newName = typeof form.get('name') === 'string' && form.get('name') ? String(form.get('name')).slice(0, 255) : file.name.slice(0, 255)
      const mime = file.type || 'application/octet-stream'
      const driveId = await sendToDrive(new File([file], newName, { type: mime }), mime, await driveParent(f.project_id))
      if (typeof driveId !== 'string') return driveId
      const { data: row, error } = await admin.from('files').update({ name: newName, mime_type: mime, size_bytes: file.size, drive_file_id: driveId })
        .eq('id', id).select('id, name, mime_type, size_bytes, folder_id').single()
      if (error) {
        await g(`/files/${driveId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) })
        return json({ error: error.message }, 500)
      }
      await admin.from('drive_trash_queue').upsert({ drive_file_id: f.drive_file_id }) // l'ancienne version part à la corbeille
      purgeQueue().catch(() => {})
      return json({ file: row })
    }

    // ----- dépôt -----
    if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return json({ error: 'Aucun fichier reçu.' }, 400)
    if (file.size > MAX_BYTES) return json({ error: `Fichier trop gros (maximum ${MAX_BYTES / 1024 / 1024} Mo).` }, 413)
    if (file.size === 0) return json({ error: 'Le fichier est vide.' }, 400)

    const str = (k: string) => { const v = form.get(k); return typeof v === 'string' && v ? v : null }
    let projectId = str('project_id'), taskId = str('task_id')
    const messageId = str('message_id')
    const folderIdRaw = str('folder_id')
    let workspaceId = str('workspace_id')

    // Les lectures ci-dessous passent par l'utilisateur : si la règle RLS refuse, la ligne est invisible.
    if (taskId) {
      const { data: t } = await me.from('tasks').select('id, project_id').eq('id', taskId).maybeSingle()
      if (!t) return json({ error: 'Tâche introuvable.' }, 404)
      projectId = t.project_id
    }
    if (messageId) {
      const { data: m } = await me.from('messages').select('id, author_id, channels(workspace_id, project_id)').eq('id', messageId).maybeSingle()
      if (!m) return json({ error: 'Message introuvable.' }, 404)
      if (m.author_id !== uid) return json({ error: 'Tu ne peux joindre un fichier qu\'à tes propres messages.' }, 403)
      const ch = m.channels as unknown as { workspace_id: string; project_id: string | null }
      workspaceId = ch.workspace_id
      if (!projectId) projectId = ch.project_id
    }
    if (projectId) {
      const { data: p } = await me.from('projects').select('id, name, workspace_id').eq('id', projectId).maybeSingle()
      if (!p) return json({ error: 'Projet introuvable.' }, 404)
      workspaceId = p.workspace_id
    }
    if (!workspaceId) return json({ error: 'Espace manquant.' }, 400)
    const { data: ws } = await me.from('workspaces').select('id').eq('id', workspaceId).maybeSingle()
    if (!ws) return json({ error: 'Accès refusé.' }, 403)

    // Dossier de l'explorateur (facultatif) : même espace, même projet.
    let folderId: string | null = null
    if (folderIdRaw) {
      const { data: fo } = await me.from('file_folders').select('id, workspace_id, project_id').eq('id', folderIdRaw).maybeSingle()
      if (!fo || fo.workspace_id !== workspaceId || (fo.project_id ?? null) !== (projectId ?? null)) return json({ error: 'Dossier introuvable.' }, 404)
      folderId = fo.id
    }

    // Dossier de destination : « Business Project / <projet> » ou « Business Project / Général »
    const parent = await driveParent(projectId)

    const mime = file.type || 'application/octet-stream'
    const driveId = await sendToDrive(file, mime, parent)
    if (typeof driveId !== 'string') return driveId

    const { data: row, error } = await admin.from('files').insert({
      workspace_id: workspaceId, project_id: projectId, task_id: taskId, message_id: messageId,
      name: file.name.slice(0, 255), mime_type: mime, size_bytes: file.size, drive_file_id: driveId, uploaded_by: uid, folder_id: folderId,
    }).select('id, name, mime_type, size_bytes, folder_id').single()
    if (error) {
      await g(`/files/${driveId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) })
      return json({ error: error.message }, 500)
    }
    purgeQueue().catch(() => {})
    return json({ file: row })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
