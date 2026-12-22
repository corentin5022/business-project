import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { ArrowUp, ChevronDown, ChevronRight, Download, Eye, FolderClosed, FolderPlus, Folder as FolderIcon, HardDrive, Home, LayoutGrid, Link2, List, ListChecks, MessageSquare, Minimize2, Move, Pencil, Search, Trash2, Upload } from 'lucide-react'
import { formatSize, normalizeLink, sizeLabel } from '../../lib/drive'
import { formatDateTime } from '../../lib/dates'
import type { FileRow, FolderRow, Profile, Project } from '../../lib/types'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { FileGlyph, metaOf } from './fileKinds'
import { DEFAULT_HINT, PRESETS } from '../../lib/quickLinks'
import { breadcrumb, canMoveTo, descendants, listLocation, ROOT, sameLoc, sortFiles, type Loc, type SortKey } from './explorerModel'
import Thumb from './Thumb'
import PreviewModal from './PreviewModal'

export type ExplorerActions = {
  upload: (files: File[], loc: Loc) => Promise<void>
  addLink: (name: string, url: string, loc: Loc) => Promise<void>
  newFolder: (name: string, loc: Loc) => Promise<void>
  renameFolder: (id: string, name: string) => Promise<void>
  deleteFolder: (id: string) => Promise<void>
  moveFiles: (ids: string[], folderId: string | null) => Promise<void>
  renameFile: (id: string, name: string) => Promise<void>
  removeFiles: (ids: string[]) => Promise<void>
  compressFile: (f: FileRow) => Promise<void>
  download: (f: FileRow) => Promise<void>
  optimize: () => void
}

const DRAG = 'application/x-bp-files'
const link = 'rounded-md px-1.5 py-0.5 hover:bg-slate-100 dark:hover:bg-white/10'

// Explorateur de fichiers façon Windows : arborescence à gauche, icônes ou liste au centre, détails à droite.
export default function ExplorerView({ projects, folders, files, people, uid, isAdmin, quota, actions, busy, notice, error, initialLoc }: {
  projects: Project[]
  folders: FolderRow[]
  files: FileRow[]
  people: Map<string, Profile>
  uid: string
  isAdmin: boolean
  quota?: { used: number; limit: number | null }
  actions: ExplorerActions
  busy?: string | null
  notice?: string | null
  error?: string | null
  initialLoc?: Loc
}) {
  const [loc, setLoc] = useState<Loc>(initialLoc ?? ROOT)
  const [view, setView] = useState<'icons' | 'list'>(() => (localStorage.getItem('bp-files-view') === 'list' ? 'list' : 'icons'))
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'name', asc: true })
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState<string[]>([])
  const [preview, setPreview] = useState<FileRow | null>(null)
  const openFile = (f: FileRow) => (f.url ? void window.open(f.url, '_blank', 'noopener,noreferrer') : setPreview(f))
  const [open, setOpen] = useState<Set<string>>(new Set(['general', 'projects']))
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [linking, setLinking] = useState<{ url: string; name: string; hint: string; error?: string } | null>(null)
  const [renaming, setRenaming] = useState<{ kind: 'file' | 'folder'; id: string } | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [dropZone, setDropZone] = useState(false)
  const [moveTo, setMoveTo] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const inTasks = loc.area === 'project' && !!loc.tasks
  const canWrite = loc.area === 'general' || (loc.area === 'project' && !inTasks)
  const cur = useMemo(() => listLocation(loc, files, folders), [loc, files, folders])
  const crumbs = useMemo(() => breadcrumb(loc, folders, projects), [loc, folders, projects])
  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders])
  const projectName = (id: string | null) => (id ? projects.find((p) => p.id === id)?.name ?? 'Projet' : 'Général')
  const canEdit = (f: FileRow) => f.uploaded_by === uid || isAdmin

  const q = query.trim().toLowerCase()
  const searching = q.length > 0
  const shownFiles = useMemo(() => sortFiles(searching ? files.filter((f) => f.name.toLowerCase().includes(q)) : cur.files, sort.key, sort.asc), [searching, files, q, cur.files, sort])
  const selFiles = useMemo(() => files.filter((f) => sel.includes(f.id)), [files, sel])
  const showWhere = searching || loc.area === 'chat' || inTasks

  useEffect(() => { setSel([]); setCreating(false); setLinking(null); setRenaming(null); setMoveTo('') }, [loc])
  useEffect(() => { localStorage.setItem('bp-files-view', view) }, [view])
  useEffect(() => { // ouvre l'arborescence jusqu'à l'endroit courant
    setOpen((o) => {
      const n = new Set(o)
      if (loc.area === 'project') { n.add('projects'); n.add('p:' + loc.projectId) }
      if (loc.area === 'general') n.add('general')
      if ((loc.area === 'general' || loc.area === 'project') && loc.folderId) {
        for (let id: string | null = loc.folderId, i = 0; id && i < 20; i++) { n.add('f:' + id); id = folderById.get(id)?.parent_id ?? null }
      }
      return n
    })
  }, [loc, folderById])

  const toggleSel = (id: string, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    if (e.shiftKey && sel.length) {
      const ids = shownFiles.map((f) => f.id)
      const a = ids.indexOf(sel[sel.length - 1]), b = ids.indexOf(id)
      if (a >= 0 && b >= 0) { setSel(ids.slice(Math.min(a, b), Math.max(a, b) + 1)); return }
    }
    setSel((s) => (e.ctrlKey || e.metaKey ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]))
  }

  const goUp = () => { if (crumbs.length > 1) setLoc(crumbs[crumbs.length - 2].loc) }

  // ----- glisser-déposer -----
  const onDragStartFile = (e: DragEvent, f: FileRow) => {
    const ids = sel.includes(f.id) ? sel : [f.id]
    if (!sel.includes(f.id)) setSel([f.id])
    e.dataTransfer.setData(DRAG, JSON.stringify(ids))
    e.dataTransfer.effectAllowed = 'move'
  }
  const dropOnFolder = (e: DragEvent, projectId: string | null, folderId: string | null) => {
    e.preventDefault(); e.stopPropagation(); setDropTarget(null)
    const raw = e.dataTransfer.getData(DRAG)
    if (!raw) return
    const ids: string[] = JSON.parse(raw)
    const moving = files.filter((f) => ids.includes(f.id))
    if (moving.some((f) => !canMoveTo(f, projectId))) { alert('Un fichier ne peut être rangé que dans son propre projet (ou dans le Général).'); return }
    void actions.moveFiles(ids, folderId)
  }
  const dragOverFolder = (e: DragEvent, key: string) => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); setDropTarget(key) } }

  const submitFolder = async () => {
    const n = name.trim()
    if (!n) return
    await actions.newFolder(n, loc)
    setName(''); setCreating(false)
  }

  // ----- arborescence -----
  const node = (k: string, label: string, icon: ReactNode, depth: number, to: Loc, kids?: ReactNode, drop?: { projectId: string | null; folderId: string | null }, count?: number) => {
    const isOpen = open.has(k)
    const active = sameLoc(loc, to)
    return (
      <li key={k}>
        <div
          onDragOver={drop ? (e) => dragOverFolder(e, k) : undefined}
          onDragLeave={() => setDropTarget((t) => (t === k ? null : t))}
          onDrop={drop ? (e) => dropOnFolder(e, drop.projectId, drop.folderId) : undefined}
          className={'flex items-center gap-1 rounded-lg py-1 pr-2 text-sm ' + (active ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200' : 'hover:bg-slate-100 dark:hover:bg-white/5') + (dropTarget === k ? ' ring-2 ring-indigo-500' : '')}
          style={{ paddingLeft: 4 + depth * 14 }}>
          {kids ? (
            <button aria-label={isOpen ? 'Replier' : 'Déplier'} className="grid h-5 w-5 place-items-center text-slate-400" onClick={() => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n })}>
              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : <span className="w-5" />}
          <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setLoc(to)}>
            {icon}<span className="truncate">{label}</span>
          </button>
          {count !== undefined && count > 0 && <span className="tnum text-xs text-slate-400">{count}</span>}
        </div>
        {kids && isOpen && <ul>{kids}</ul>}
      </li>
    )
  }
  const folderNodes = (projectId: string | null, parent: string | null, depth: number): ReactNode[] =>
    folders.filter((f) => (f.project_id ?? null) === projectId && (f.parent_id ?? null) === parent).map((f) => {
      const hasKids = folders.some((x) => x.parent_id === f.id)
      const to: Loc = projectId ? { area: 'project', projectId, folderId: f.id } : { area: 'general', folderId: f.id }
      return node('f:' + f.id, f.name, <FolderClosed size={16} className="shrink-0 text-amber-500" />, depth, to, hasKids ? folderNodes(projectId, f.id, depth + 1) : undefined, { projectId, folderId: f.id })
    })
  const countIn = (pid: string | null) => files.filter((f) => (f.project_id ?? null) === pid && !f.message_id).length

  // ----- contenu -----
  const total = files.reduce((s, f) => s + f.size_bytes, 0)
  const pct = quota?.limit ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : null
  const th = (key: SortKey, label: string, cls = '') => (
    <th className={'cursor-pointer select-none px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 ' + cls} onClick={() => setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: true }))}>
      {label}{sort.key === key && (sort.asc ? ' ▲' : ' ▼')}
    </th>
  )
  const where = (f: FileRow) => (f.message_id ? 'Chat' : f.task_id ? projectName(f.project_id) + ' · tâche' : projectName(f.project_id) + (f.folder_id ? ' / ' + (folderById.get(f.folder_id)?.name ?? '') : ''))
  const who = (f: FileRow) => (f.uploaded_by ? people.get(f.uploaded_by)?.first_name : '') || 'Quelqu’un'
  const one = selFiles.length === 1 ? selFiles[0] : null
  const curFolder = (loc.area === 'general' || (loc.area === 'project' && !loc.tasks)) && loc.folderId ? folderById.get(loc.folderId) ?? null : null

  // dossiers de destination possibles pour « Déplacer vers… »
  const moveChoices = useMemo(() => {
    if (!selFiles.length) return []
    const pid = selFiles[0].project_id ?? null
    if (selFiles.some((f) => !canMoveTo(f, pid))) return []
    const path = (f: FolderRow): string => (f.parent_id && folderById.get(f.parent_id) ? path(folderById.get(f.parent_id)!) + ' / ' : '') + f.name
    return folders.filter((f) => (f.project_id ?? null) === pid).map((f) => ({ id: f.id, label: path(f) })).sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  }, [selFiles, folders, folderById])
  const movable = selFiles.length > 0 && selFiles.every((f) => canMoveTo(f, selFiles[0].project_id ?? null))

  const renameRow = (kind: 'file' | 'folder', id: string, initial: string) => (
    <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('n') ?? '').trim(); if (v) { if (kind === 'file') await actions.renameFile(id, v); else await actions.renameFolder(id, v) } setRenaming(null) }}>
      <input name="n" className={inputCls} defaultValue={initial} autoFocus maxLength={kind === 'file' ? 255 : 80} aria-label="Nouveau nom" onFocus={(e) => { const dot = initial.lastIndexOf('.'); e.currentTarget.setSelectionRange(0, kind === 'file' && dot > 0 ? dot : initial.length) }} />
      <button className={primaryBtn} type="submit">OK</button>
      <button className={ghostBtn} type="button" onClick={() => setRenaming(null)}>Annuler</button>
    </form>
  )

  const tile = (key: string, icon: ReactNode, title: string, sub: string, onOpen: () => void, drop?: { projectId: string | null; folderId: string | null }) => (
    <button key={key} onClick={onOpen}
      onDragOver={drop ? (e) => dragOverFolder(e, 't' + key) : undefined} onDragLeave={() => setDropTarget(null)} onDrop={drop ? (e) => dropOnFolder(e, drop.projectId, drop.folderId) : undefined}
      className={'flex flex-col items-center gap-1 rounded-xl border p-3 text-center hover:bg-slate-50 dark:hover:bg-white/5 ' + (dropTarget === 't' + key ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950' : 'border-transparent')}>
      <span className="grid h-[84px] place-items-center">{icon}</span>
      <span className="line-clamp-2 w-full break-words text-sm font-medium leading-tight">{title}</span>
      <span className="text-xs text-slate-400">{sub}</span>
    </button>
  )

  return (
    <div className="flex flex-col gap-3">
      {/* barre d'outils */}
      <div className="card flex flex-wrap items-center gap-2 p-2.5">
        <button className={ghostBtn + ' !px-2.5'} onClick={goUp} disabled={loc.area === 'root'} aria-label="Dossier parent" title="Dossier parent"><ArrowUp size={16} /></button>
        <nav aria-label="Chemin" className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5 text-sm">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1
            const target = c.loc.area === 'general' ? { p: null as string | null, f: c.loc.folderId } : c.loc.area === 'project' && !c.loc.tasks ? { p: c.loc.projectId, f: c.loc.folderId } : null
            return (
              <span key={i} className="flex items-center gap-0.5">
                {i > 0 && <ChevronRight size={14} className="text-slate-300" />}
                <button className={link + (last ? ' font-semibold' : ' text-slate-500 dark:text-slate-400')} onClick={() => setLoc(c.loc)}
                  onDragOver={target ? (e) => dragOverFolder(e, 'c' + i) : undefined} onDragLeave={() => setDropTarget(null)}
                  onDrop={target ? (e) => dropOnFolder(e, target.p, target.f) : undefined}
                  style={dropTarget === 'c' + i ? { outline: '2px solid #6366f1' } : undefined}>
                  {i === 0 ? <span className="flex items-center gap-1"><Home size={14} />{c.label}</span> : c.label}
                </button>
              </span>
            )
          })}
        </nav>
        <div className="relative w-full lg:w-auto">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + ' !pl-8 lg:!w-44'} placeholder="Chercher…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Chercher un fichier" />
        </div>
        <div className="flex overflow-hidden rounded-lg border border-slate-300 dark:border-slate-600" role="group" aria-label="Affichage">
          <button className={'px-2.5 py-2 ' + (view === 'icons' ? 'bg-indigo-600 text-white' : '')} onClick={() => setView('icons')} aria-label="Icônes" aria-pressed={view === 'icons'}><LayoutGrid size={15} /></button>
          <button className={'px-2.5 py-2 ' + (view === 'list' ? 'bg-indigo-600 text-white' : '')} onClick={() => setView('list')} aria-label="Liste" aria-pressed={view === 'list'}><List size={15} /></button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files?.length) void actions.upload(Array.from(e.target.files), loc); e.target.value = '' }} />
        <button className={primaryBtn + ' inline-flex items-center gap-1.5'} disabled={!canWrite || !!busy} onClick={() => input.current?.click()} title={canWrite ? '' : 'Ouvre un projet ou le Général pour envoyer des fichiers'}><Upload size={15} /> Envoyer</button>
        <button className={ghostBtn + ' inline-flex items-center gap-1.5'} disabled={!canWrite} onClick={() => setCreating((v) => !v)}><FolderPlus size={15} /> Nouveau dossier</button>
        <button className={ghostBtn + ' inline-flex items-center gap-1.5'} disabled={!canWrite} onClick={() => setLinking((v) => (v ? null : { url: '', name: '', hint: DEFAULT_HINT }))} title="Canva, document ou Excel partagé, ou un fichier trop lourd"><Link2 size={15} /> Ajouter un raccourci</button>
        {curFolder && renaming?.id !== curFolder.id && (
          <>
            <button className={ghostBtn + ' inline-flex items-center gap-1.5'} onClick={() => setRenaming({ kind: 'folder', id: curFolder.id })}><Pencil size={14} /> Renommer le dossier</button>
            {(curFolder.created_by === uid || isAdmin) && (
              <button className={ghostBtn + ' inline-flex items-center gap-1.5 !text-red-600'} onClick={() => {
                const n = descendants(curFolder.id, folders).length
                if (confirm(`Supprimer le dossier « ${curFolder.name} »${n ? ` et ses ${n} sous-dossier(s)` : ''} ? Les fichiers qu’il contient ne sont pas supprimés : ils reviennent à la racine.`)) void actions.deleteFolder(curFolder.id).then(goUp)
              }}><Trash2 size={14} /> Supprimer le dossier</button>
            )}
          </>
        )}
        <button className={ghostBtn + ' ml-auto inline-flex items-center gap-1.5'} onClick={actions.optimize}><Minimize2 size={15} /> Optimiser le stockage</button>
      </div>

      {creating && (
        <form className="card flex flex-wrap gap-2 p-3" onSubmit={(e) => { e.preventDefault(); void submitFolder() }}>
          <input className={inputCls + ' max-w-xs'} placeholder="Nom du dossier" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} aria-label="Nom du nouveau dossier" />
          <button className={primaryBtn} type="submit" disabled={!name.trim()}>Créer</button>
          <button className={ghostBtn} type="button" onClick={() => { setCreating(false); setName('') }}>Annuler</button>
        </form>
      )}
      {linking && (
        <form className="card flex flex-wrap items-start gap-2 p-3" onSubmit={async (e) => {
          e.preventDefault()
          const url = normalizeLink(linking.url)
          if (!url) return setLinking({ ...linking, error: 'Cette adresse n’est pas valide. Copie-la depuis la barre du navigateur.' })
          await actions.addLink(linking.name.trim() || new URL(url).hostname, url, loc)
          setLinking(null)
        }}>
          <div className="flex basis-full flex-wrap gap-2 text-xs">
            {PRESETS.map((p) => <button type="button" key={p.button} className="rounded-full bg-slate-100 px-3 py-1 font-medium hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600" onClick={() => setLinking({ url: p.url, name: p.name, hint: p.hint })}>{p.button}</button>)}
          </div>
          <input className={inputCls + ' min-w-48 flex-1'} autoFocus placeholder="Adresse (https://…)" value={linking.url} onChange={(e) => setLinking({ ...linking, url: e.target.value, error: undefined })} aria-label="Adresse du lien" />
          <input className={inputCls + ' max-w-xs'} maxLength={255} placeholder="Nom (ex. Support d’oral)" value={linking.name} onChange={(e) => setLinking({ ...linking, name: e.target.value })} aria-label="Nom du lien" />
          <button className={primaryBtn} type="submit" disabled={!linking.url.trim()}>Ajouter</button>
          <button className={ghostBtn} type="button" onClick={() => setLinking(null)}>Annuler</button>
          <p className="basis-full text-xs text-slate-500 dark:text-slate-400">{linking.hint}</p>
          {linking.error && <p role="alert" className="basis-full text-sm text-red-600 dark:text-red-400">{linking.error}</p>}
        </form>
      )}
      {renaming?.kind === 'folder' && folderById.get(renaming.id) && <div className="card p-3">{renameRow('folder', renaming.id, folderById.get(renaming.id)!.name)}</div>}
      {(busy || notice || error) && (
        <p role={error ? 'alert' : 'status'} className={'rounded-lg px-3 py-2 text-sm ' + (error ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200')}>{error ?? busy ?? notice}</p>
      )}

      <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_280px]">
        {/* arborescence */}
        <aside className="card hidden max-h-[70vh] overflow-auto p-2 md:block" aria-label="Dossiers">
          <ul>
            {node('root', 'Fichiers', <HardDrive size={16} className="shrink-0 text-slate-400" />, 0, ROOT)}
            {node('general', 'Général', <FolderIcon size={16} className="shrink-0 text-amber-500" />, 0, { area: 'general', folderId: null }, folderNodes(null, null, 1), { projectId: null, folderId: null }, countIn(null))}
            {node('projects', 'Projets', <FolderIcon size={16} className="shrink-0 text-slate-400" />, 0, ROOT, projects.map((p) =>
              node('p:' + p.id, p.name, <span className="grid h-4 w-4 shrink-0 place-items-center"><span className="h-3 w-3 rounded" style={{ background: p.color }} /></span>, 1,
                { area: 'project', projectId: p.id, folderId: null }, folderNodes(p.id, null, 2), { projectId: p.id, folderId: null }, countIn(p.id))))}
            {node('chat', 'Pièces jointes du chat', <MessageSquare size={16} className="shrink-0 text-slate-400" />, 0, { area: 'chat' }, undefined, undefined, files.filter((f) => f.message_id).length)}
          </ul>
        </aside>

        {/* contenu */}
        <section
          className={'card min-h-[320px] p-3 ' + (dropZone ? 'ring-2 ring-indigo-500' : '')}
          onDragOver={(e) => { if (canWrite && !e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); setDropZone(true) } }}
          onDragLeave={() => setDropZone(false)}
          onDrop={(e) => { setDropZone(false); if (canWrite && e.dataTransfer.files.length) { e.preventDefault(); void actions.upload(Array.from(e.dataTransfer.files), loc) } }}
          onClick={(e) => { if (e.target === e.currentTarget) setSel([]) }}>
          {searching && <p className="mb-2 text-sm text-slate-500">{shownFiles.length} résultat{shownFiles.length > 1 ? 's' : ''} pour « {query} » dans tout l’espace.</p>}

          {loc.area === 'root' && !searching && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {tile('general', <FolderIcon size={40} className="text-amber-500" fill="currentColor" fillOpacity={0.25} />, 'Général', `${countIn(null)} fichier(s)`, () => setLoc({ area: 'general', folderId: null }), { projectId: null, folderId: null })}
              {projects.map((p) => tile('p' + p.id, <FolderIcon size={40} style={{ color: p.color }} fill="currentColor" fillOpacity={0.25} />, p.name, `${countIn(p.id)} fichier(s)`, () => setLoc({ area: 'project', projectId: p.id, folderId: null }), { projectId: p.id, folderId: null }))}
              {tile('chat', <MessageSquare size={36} className="text-slate-400" />, 'Pièces jointes du chat', `${files.filter((f) => f.message_id).length} fichier(s)`, () => setLoc({ area: 'chat' }))}
            </div>
          )}

          {loc.area !== 'root' && !searching && (
            <>
              {(cur.folders.length > 0 || cur.taskFiles > 0) && (
                <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {cur.folders.map((f) => {
                    const pid = loc.area === 'project' ? loc.projectId : null
                    return tile(f.id, <FolderIcon size={40} className="text-amber-500" fill="currentColor" fillOpacity={0.25} />, f.name,
                      `${files.filter((x) => x.folder_id === f.id).length + folders.filter((x) => x.parent_id === f.id).length} élément(s)`,
                      () => setLoc(pid ? { area: 'project', projectId: pid, folderId: f.id } : { area: 'general', folderId: f.id }), { projectId: pid, folderId: f.id })
                  })}
                  {loc.area === 'project' && cur.taskFiles > 0 && tile('tasks', <ListChecks size={36} className="text-slate-400" />, 'Pièces jointes des tâches', `${cur.taskFiles} fichier(s)`, () => setLoc({ area: 'project', projectId: loc.projectId, folderId: null, tasks: true }))}
                </div>
              )}
              {cur.folders.length === 0 && shownFiles.length === 0 && cur.taskFiles === 0 && (
                <p className="py-12 text-center text-sm text-slate-400">{canWrite ? 'Dossier vide. Glisse des fichiers ici ou clique sur « Envoyer ».' : 'Aucun fichier ici.'}</p>
              )}
            </>
          )}

          {(loc.area !== 'root' || searching) && shownFiles.length > 0 && (view === 'icons' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {shownFiles.map((f) => (
                <div key={f.id} draggable={!f.task_id && !f.message_id} onDragStart={(e) => onDragStartFile(e, f)}
                  onClick={(e) => toggleSel(f.id, e)} onDoubleClick={() => openFile(f)}
                  className={'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center ' + (sel.includes(f.id) ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950' : 'border-transparent hover:bg-slate-50 dark:hover:bg-white/5')}
                  role="button" tabIndex={0} aria-pressed={sel.includes(f.id)} aria-label={f.name}
                  onKeyDown={(e) => { if (e.key === 'Enter') openFile(f); else if (e.key === ' ') { e.preventDefault(); toggleSel(f.id, e) } }}>
                  <Thumb file={f} size={84} />
                  <span className="line-clamp-2 w-full break-words text-sm leading-tight">{f.name}</span>
                  {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-200">Ouvrir ↗</a>}
                  <span className="text-xs text-slate-400">{sizeLabel(f)}{searching ? ' · ' + where(f) : ''}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    {th('name', 'Nom')}
                    {showWhere && <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Emplacement</th>}
                    {th('type', 'Type', 'hidden sm:table-cell')}{th('size', 'Taille')}{th('date', 'Ajouté le', 'hidden md:table-cell')}
                    <th className="hidden px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 md:table-cell">Par</th>
                  </tr>
                </thead>
                <tbody>
                  {shownFiles.map((f) => (
                    <tr key={f.id} draggable={!f.task_id && !f.message_id} onDragStart={(e) => onDragStartFile(e, f)} onClick={(e) => toggleSel(f.id, e)} onDoubleClick={() => openFile(f)}
                      className={'cursor-pointer border-b border-slate-100 dark:border-slate-700/60 ' + (sel.includes(f.id) ? 'bg-indigo-50 dark:bg-indigo-950' : 'hover:bg-slate-50 dark:hover:bg-white/5')}>
                      <td className="px-3 py-1.5"><span className="flex items-center gap-2"><FileGlyph mime={f.mime_type} name={f.name} url={f.url} size={26} /><span className="truncate">{f.name}</span>{f.url && <a href={f.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="shrink-0 rounded-md px-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">Ouvrir ↗</a>}</span></td>
                      {showWhere && <td className="px-3 py-1.5 text-slate-500">{where(f)}</td>}
                      <td className="hidden px-3 py-1.5 text-slate-500 sm:table-cell">{metaOf(f).label}</td>
                      <td className="tnum px-3 py-1.5 text-slate-500">{sizeLabel(f)}</td>
                      <td className="hidden px-3 py-1.5 text-slate-500 md:table-cell">{formatDateTime(f.created_at)}</td>
                      <td className="hidden px-3 py-1.5 text-slate-500 md:table-cell">{who(f)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {loc.area !== 'root' && !searching && view === 'icons' && shownFiles.length > 1 && (
            <p className="mt-3 text-center text-xs text-slate-400">Astuce : Ctrl+clic pour en choisir plusieurs, glisse-les sur un dossier pour les ranger.</p>
          )}
        </section>

        {/* détails */}
        <aside className="card p-4 md:col-span-2 xl:col-span-1" aria-label="Détails">
          {selFiles.length === 0 && (
            <div className="text-sm text-slate-500 dark:text-slate-400">
              <p className="font-medium text-slate-700 dark:text-slate-200">Détails</p>
              <p className="mt-1">Clique sur un fichier pour voir ses infos et agir dessus.</p>
              <p className="tnum mt-3">{files.length} fichier(s) · {formatSize(total)}</p>
              {quota && (
                <div className="mt-3">
                  <p className="text-xs">Drive du groupe : {formatSize(quota.used)}{quota.limit ? ' / ' + formatSize(quota.limit) : ''}</p>
                  {pct !== null && <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="progressbar" aria-label="Espace Drive utilisé" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className={'h-full ' + (pct > 85 ? 'bg-red-500' : 'bg-indigo-600')} style={{ width: Math.max(pct, 1) + '%' }} /></div>}
                </div>
              )}
            </div>
          )}
          {one && (
            <div className="flex flex-col gap-3 text-sm">
              <div className="mx-auto"><Thumb file={one} size={140} /></div>
              {renaming?.kind === 'file' && renaming.id === one.id ? renameRow('file', one.id, one.name) : <p className="break-words text-center font-semibold">{one.name}</p>}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <dt>Type</dt><dd>{metaOf(one).label}</dd>
                <dt>Taille</dt><dd>{sizeLabel(one)}</dd>
                <dt>Ajouté</dt><dd>{formatDateTime(one.created_at)}</dd>
                <dt>Par</dt><dd>{who(one)}</dd>
                <dt>Dans</dt><dd>{where(one)}</dd>
              </dl>
              <div className="flex flex-wrap gap-2">
                {one.url ? (
                  <a className={primaryBtn} href={one.url} target="_blank" rel="noopener noreferrer"><Link2 size={14} /> Ouvrir le lien</a>
                ) : (
                  <>
                    <button className={primaryBtn + ' inline-flex items-center gap-1.5'} onClick={() => setPreview(one)}><Eye size={14} /> Aperçu</button>
                    <button className={ghostBtn + ' inline-flex items-center gap-1.5'} onClick={() => void actions.download(one)}><Download size={14} /> Télécharger</button>
                  </>
                )}
                <button className={ghostBtn + ' inline-flex items-center gap-1.5'} onClick={() => setRenaming({ kind: 'file', id: one.id })}><Pencil size={14} /> Renommer</button>
                {canEdit(one) && one.size_bytes >= 300 * 1024 && <button className={ghostBtn + ' inline-flex items-center gap-1.5'} onClick={() => void actions.compressFile(one)}><Minimize2 size={14} /> Compresser</button>}
              </div>
            </div>
          )}
          {selFiles.length > 1 && <p className="text-sm font-medium">{selFiles.length} fichiers sélectionnés · {formatSize(selFiles.reduce((s, f) => s + f.size_bytes, 0))}</p>}
          {selFiles.length >= 1 && (
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
              {movable && (moveChoices.length > 0 || selFiles.some((f) => f.folder_id)) && (
                <div className="flex gap-2">
                  <select className={inputCls + ' min-w-0 flex-1'} value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Déplacer vers">
                    <option value="">Déplacer vers…</option>
                    {selFiles.some((f) => f.folder_id) && <option value="__root__">↑ Racine du {selFiles[0].project_id ? 'projet' : 'Général'}</option>}
                    {moveChoices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                  <button className={ghostBtn + ' inline-flex items-center gap-1'} disabled={!moveTo} onClick={() => { void actions.moveFiles(sel, moveTo === '__root__' ? null : moveTo); setMoveTo('') }}><Move size={14} /> OK</button>
                </div>
              )}
              {selFiles.every(canEdit)
                ? <button className={ghostBtn + ' inline-flex items-center justify-center gap-1.5 !text-red-600'} onClick={() => void actions.removeFiles(sel)}><Trash2 size={14} /> Supprimer{selFiles.length > 1 ? ` (${selFiles.length})` : ''}</button>
                : <p className="text-xs text-slate-400">Seul l’auteur d’un fichier ou un administrateur peut le supprimer.</p>}
            </div>
          )}
        </aside>
      </div>

      {preview && <PreviewModal file={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
