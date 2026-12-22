import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useFiles } from '../../hooks/useFiles'
import { useFolders } from '../../hooks/useFolders'
import { useProjects } from '../../hooks/useProjects'
import { deleteFile, LINK_MIME, normalizeLink } from '../../lib/drive'
import { frenchError } from '../../lib/errors'
import { DEFAULT_HINT, PRESETS } from '../../lib/quickLinks'
import { reportError } from '../../lib/write'
import { supabase } from '../../lib/supabase'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import type { FileRow } from '../../lib/types'
import { FileGlyph, metaOf } from '../files/fileKinds'
import { breadcrumb, type Loc } from '../files/explorerModel'

// Tous les raccourcis rangés dans les dossiers, réunis au même endroit.
export default function ShortcutsTab({ ws, uid, isAdmin }: { ws: string; uid: string; isAdmin: boolean }) {
  const qc = useQueryClient()
  const { data: files = [] } = useFiles({ workspaceId: ws })
  const { data: folders = [] } = useFolders(ws)
  const { data: projects = [] } = useProjects(ws, { all: true })
  const [form, setForm] = useState<{ name: string; url: string; hint: string; place: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Les endroits où l'on peut ranger : le Général, les projets et leurs dossiers.
  const locs: Loc[] = [
    { area: 'general', folderId: null },
    ...folders.filter((f) => !f.project_id).map((f): Loc => ({ area: 'general', folderId: f.id })),
    ...projects.flatMap((p): Loc[] => [
      { area: 'project', projectId: p.id, folderId: null },
      ...folders.filter((f) => f.project_id === p.id).map((f): Loc => ({ area: 'project', projectId: p.id, folderId: f.id })),
    ]),
  ]
  const label = (loc: Loc) => breadcrumb(loc, folders, projects).slice(1).map((c) => c.label).join(' › ')
  const locOf = (f: FileRow): Loc => (f.project_id ? { area: 'project', projectId: f.project_id, folderId: f.folder_id } : { area: 'general', folderId: f.folder_id })
  const places = locs.map((loc) => ({ loc, key: JSON.stringify(loc), label: label(loc) }))

  const links = files.filter((f) => f.url)
  const groups = places.map((p) => ({ ...p, links: links.filter((f) => JSON.stringify(locOf(f)) === p.key).sort((a, b) => a.name.localeCompare(b.name, 'fr')) })).filter((g) => g.links.length)

  const start = (p?: (typeof PRESETS)[number]) => {
    setError(null)
    setForm((cur) => ({ name: p?.name ?? '', url: p?.url ?? '', hint: p?.hint ?? DEFAULT_HINT, place: cur?.place ?? places[0].key }))
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const url = normalizeLink(form!.url)
    if (!url) return setError('Cette adresse n’est pas valide. Copie-la depuis la barre du navigateur.')
    const loc = JSON.parse(form!.place) as Loc
    if (loc.area !== 'general' && loc.area !== 'project') return
    setBusy(true)
    const { error: err } = await supabase.from('files').insert({
      workspace_id: ws, project_id: loc.area === 'project' ? loc.projectId : null, folder_id: loc.folderId,
      name: form!.name.trim() || new URL(url).hostname.replace(/^www\./, ''), url, mime_type: LINK_MIME, uploaded_by: uid,
    })
    setBusy(false)
    if (err) return setError(frenchError(err.message))
    setForm(null)
    await qc.invalidateQueries({ queryKey: ['files'] })
  }

  async function remove(f: FileRow) {
    if (!window.confirm(`Retirer le raccourci « ${f.name} » ? Le document lui-même n’est pas supprimé.`)) return
    try { await deleteFile(f.id) } catch (e) { reportError((e as Error).message) }
    await qc.invalidateQueries({ queryKey: ['files'] })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-60 flex-1 text-sm text-slate-500 dark:text-slate-400">Canva, documents et Excel partagés de l’équipe. Ils sont rangés dans les dossiers de <Link to="/fichiers" className="font-medium text-indigo-600 underline dark:text-indigo-300">Fichiers</Link>.</p>
        <button className={primaryBtn} onClick={() => (form ? setForm(null) : start())}>+ Ajouter un raccourci</button>
      </div>

      {form && (
        <form onSubmit={add} className="card flex flex-col gap-2 p-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {PRESETS.map((p) => <button type="button" key={p.button} className="rounded-full bg-slate-100 px-3 py-1 font-medium hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600" onClick={() => start(p)}>{p.button}</button>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <input className={inputCls + ' max-w-xs'} maxLength={255} placeholder="Nom (ex. Budget)" aria-label="Nom du raccourci" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={inputCls + ' min-w-48 flex-1'} autoFocus placeholder="Adresse (https://…)" aria-label="Adresse du raccourci" value={form.url} onChange={(e) => { setForm({ ...form, url: e.target.value }); setError(null) }} />
          </div>
          <label className="flex flex-wrap items-center gap-2 text-sm">Ranger dans
            <select className={inputCls + ' max-w-sm'} value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })}>
              {places.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400">{form.hint}</p>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button className={primaryBtn} type="submit" disabled={busy || !form.url.trim()}>Ajouter</button>
            <button className={ghostBtn} type="button" onClick={() => setForm(null)}>Annuler</button>
          </div>
        </form>
      )}

      {groups.length === 0 && <p className="card p-6 text-center text-sm text-slate-400">Aucun raccourci pour l’instant. Ajoute votre Canva, votre document ou votre Excel partagé.</p>}
      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{g.label}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {g.links.map((f) => (
              <li key={f.id} className="card flex items-center overflow-hidden">
                <a href={f.url!} target="_blank" rel="noopener noreferrer" title={f.url!} className="flex min-w-0 flex-1 items-center gap-3 p-3 transition hover:bg-slate-50 dark:hover:bg-white/5">
                  <FileGlyph mime={f.mime_type} name={f.name} url={f.url} size={38} />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{f.name}</span><span className="block truncate text-xs text-slate-400">{metaOf(f).label} · ouvrir ↗</span></span>
                </a>
                {(isAdmin || f.uploaded_by === uid) && (
                  <button className="self-stretch px-3 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10" aria-label={`Retirer ${f.name}`} onClick={() => remove(f)}>✕</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
