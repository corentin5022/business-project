import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ImagePlus, Link2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useFiles } from '../../hooks/useFiles'
import { normalizeLink, uploadFile } from '../../lib/drive'
import { frenchError } from '../../lib/errors'
import { firstUrl } from '../../lib/quickLinks'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import LinkPreview from './LinkPreview'
import { forgetShare, pendingShare } from '../../lib/share'

// Les photos publiées sont rangées dans « Général › Publications ».
async function publicationsFolder(ws: string, uid: string): Promise<string | undefined> {
  const found = await supabase.from('file_folders').select('id').eq('workspace_id', ws).is('project_id', null).is('parent_id', null).eq('name', 'Publications').limit(1)
  if (found.data?.length) return found.data[0].id
  const made = await supabase.from('file_folders').insert({ workspace_id: ws, project_id: null, parent_id: null, name: 'Publications', created_by: uid }).select('id').single()
  return made.data?.id
}

export default function PostComposer({ ws, uid }: { ws: string; uid: string }) {
  const qc = useQueryClient()
  const { data: files = [] } = useFiles({ workspaceId: ws })
  const shortcuts = files.filter((f) => f.url)
  const [body, setBody] = useState(() => pendingShare() ?? '') // contenu partagé depuis le téléphone
  useEffect(() => { forgetShare() }, [])
  const [link, setLink] = useState<{ url: string; name: string } | null>(null) // raccourci joint
  const [adding, setAdding] = useState(false)
  const [typed, setTyped] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const uploaded = useRef<{ file: File; id: string } | null>(null) // évite de renvoyer la photo si la publication échoue
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const found = link ? null : firstUrl(body)
  const url = link?.url ?? (found ? normalizeLink(found) : null)
  const linkName = link?.name || shortcuts.find((s) => s.url === url)?.name || null

  function attachTyped() {
    const u = normalizeLink(typed)
    if (!u) return setError('Cette adresse n’est pas valide. Copie-la depuis la barre du navigateur.')
    setLink({ url: u, name: '' }); setTyped(''); setAdding(false); setError(null)
  }

  async function publish() {
    if (busy || (!body.trim() && !url && !file)) return
    setBusy(true); setError(null)
    try {
      let fileId: string | null = null
      if (file) {
        if (uploaded.current?.file !== file) {
          const r = await uploadFile(file, { workspaceId: ws, folderId: await publicationsFolder(ws, uid) })
          uploaded.current = { file, id: (r.file as { id: string }).id }
        }
        fileId = uploaded.current.id
      }
      const { error: err } = await supabase.from('posts').insert({ workspace_id: ws, author_id: uid, body: body.trim(), url, link_name: linkName, file_id: fileId })
      if (err) throw err
      setBody(''); setLink(null); setFile(null); setAdding(false); uploaded.current = null
      await Promise.all(['posts', 'files', 'folders', 'activity'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    } catch (e) {
      setError(frenchError((e as Error).message)) // le texte reste dans la zone
    } finally { setBusy(false) }
  }

  return (
    <div className="card mt-4 flex flex-col gap-3 p-4">
      <textarea className={inputCls + ' min-h-20 resize-y'} maxLength={4000} placeholder="Quoi de neuf ? Partage une avancée, une idée, un lien…" aria-label="Nouvelle publication" value={body} onChange={(e) => setBody(e.target.value)} />

      {url && (
        <div className="relative">
          <LinkPreview url={url} name={linkName} />
          {link && <button type="button" className="absolute right-2 top-2 rounded-full bg-slate-900/70 p-1 text-white" aria-label="Retirer le raccourci" onClick={() => setLink(null)}><X size={14} /></button>}
        </div>
      )}
      {file && (
        <p className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-white/5">
          <span className="min-w-0 flex-1 truncate">📎 {file.name}</span>
          <button type="button" aria-label="Retirer le fichier" onClick={() => setFile(null)}><X size={14} /></button>
        </p>
      )}

      {adding && (
        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          {shortcuts.length > 0 && (
            <select className={inputCls} aria-label="Raccourci de l’équipe" value="" onChange={(e) => { const s = shortcuts.find((x) => x.id === e.target.value); if (s) { setLink({ url: s.url!, name: s.name }); setAdding(false) } }}>
              <option value="">Choisir un raccourci de l’équipe…</option>
              {shortcuts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <div className="flex flex-wrap gap-2">
            <input className={inputCls + ' min-w-48 flex-1'} placeholder={shortcuts.length ? 'ou colle une adresse (https://…)' : 'Colle une adresse : Canva, document, Excel…'} aria-label="Adresse à partager" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); attachTyped() } }} />
            <button type="button" className={ghostBtn} disabled={!typed.trim()} onClick={attachTyped}>Joindre</button>
          </div>
          <p className="text-xs text-slate-400">L’aperçu s’affiche si le document est partagé avec « toute personne disposant du lien ».</p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = '' }} />
        <button type="button" className={ghostBtn + ' inline-flex items-center gap-1.5'} aria-expanded={adding} onClick={() => setAdding((v) => !v)}><Link2 size={15} /> Raccourci</button>
        <button type="button" className={ghostBtn + ' inline-flex items-center gap-1.5'} onClick={() => input.current?.click()}><ImagePlus size={15} /> Photo ou fichier</button>
        <button type="button" className={primaryBtn + ' ml-auto'} disabled={busy || (!body.trim() && !url && !file)} onClick={() => void publish()}>{busy ? 'Publication…' : 'Publier'}</button>
      </div>
    </div>
  )
}

