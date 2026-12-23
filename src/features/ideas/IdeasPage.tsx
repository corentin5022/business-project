import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Lightbulb, ThumbsUp, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { tryWrite } from '../../lib/write'
import { frenchError } from '../../lib/errors'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { useIdeas, type Idea } from '../../hooks/useExtras'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useAuth } from '../auth/AuthProvider'
import { Empty, PageHeader } from '../../components/ui'
import Modal from '../../components/ui/Modal'
import { NewTag } from '../../components/Fresh'
import type { Profile } from '../../lib/types'

// Boîte à idées : on propose, l'équipe vote, une idée retenue devient une tâche en un clic.
export default function IdeasPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: ideas = [] } = useIdeas(ws)
  const { data: projects = [] } = useProjects(ws)
  const { data: tasks = [] } = useTasks()
  const { data: members } = useMembers(ws)
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [converting, setConverting] = useState<Idea | null>(null)
  const [showRejected, setShowRejected] = useState(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['ideas'] })

  const sorted = useMemo(() => [...ideas].sort((a, b) => b.idea_votes.length - a.idea_votes.length || b.created_at.localeCompare(a.created_at)), [ideas])
  const open = sorted.filter((i) => i.status === 'open')
  const retained = sorted.filter((i) => i.status === 'retained')
  const rejected = sorted.filter((i) => i.status === 'rejected')

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setError(null)
    const { error: err } = await supabase.from('ideas').insert({ workspace_id: ws, title: title.trim(), body: body.trim(), created_by: uid })
    if (err) return setError(frenchError(err.message))
    setTitle(''); setBody(''); refresh()
  }
  async function vote(i: Idea) {
    const mine = i.idea_votes.some((v) => v.user_id === uid)
    await tryWrite(mine
      ? supabase.from('idea_votes').delete().match({ idea_id: i.id, user_id: uid })
      : supabase.from('idea_votes').insert({ idea_id: i.id, user_id: uid }))
    refresh()
  }
  async function setStatus(i: Idea, status: 'open' | 'rejected') {
    const { error: err } = await supabase.rpc('set_idea_status', { p_idea: i.id, p_status: status })
    if (err) setError(frenchError(err.message))
    refresh()
  }
  async function remove(i: Idea) {
    if (!confirm('Supprimer cette idée ?')) return
    await tryWrite(supabase.from('ideas').delete().eq('id', i.id))
    refresh()
  }

  const card = (i: Idea, retainedView = false) => {
    const mine = i.idea_votes.some((v) => v.user_id === uid)
    const canEdit = i.created_by === uid || info.role === 'admin'
    const author = i.created_by ? people.get(i.created_by)?.first_name : null
    const task = i.task_id ? tasks.find((t) => t.id === i.task_id) : null
    return (
      <li key={i.id} className="card flex items-start gap-3 p-4">
        <button onClick={() => vote(i)} disabled={retainedView || i.status === 'rejected'} aria-pressed={mine} aria-label={mine ? 'Retirer mon vote' : 'Voter pour cette idée'}
          className={'flex w-12 shrink-0 flex-col items-center rounded-xl border px-2 py-1.5 text-sm transition ' + (mine ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700')}>
          <ThumbsUp size={16} /><span className="tnum font-semibold">{i.idea_votes.length}</span>
        </button>
        <div className="min-w-0 flex-1">
          <p className={'font-semibold ' + (i.status === 'rejected' ? 'text-slate-400 line-through' : '')}>{i.title}<NewTag section="idees" at={i.created_at} by={i.created_by} /></p>
          {i.body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{i.body}</p>}
          <p className="mt-1 text-xs text-slate-400">{author ? `Proposée par ${author}` : 'Proposée'} · {new Date(i.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            {i.status === 'open' && <button className={primaryBtn + ' !px-2.5 !py-1'} onClick={() => setConverting(i)}>Retenir → tâche</button>}
            {retainedView && task && <Link className="text-emerald-700 hover:underline dark:text-emerald-300" to={`/projets/${task.project_id}?tache=${task.id}`}>✅ Devenue une tâche — ouvrir</Link>}
            {retainedView && !task && <span className="text-emerald-700 dark:text-emerald-300">✅ Retenue</span>}
            {canEdit && i.status === 'open' && <button className={ghostBtn + ' !px-2.5 !py-1'} onClick={() => setStatus(i, 'rejected')}>Écarter</button>}
            {canEdit && i.status === 'rejected' && <button className={ghostBtn + ' !px-2.5 !py-1'} onClick={() => setStatus(i, 'open')}>Rouvrir</button>}
            {canEdit && !retainedView && <button className="ml-auto text-slate-400 hover:text-red-600" aria-label="Supprimer l’idée" onClick={() => remove(i)}><Trash2 size={15} /></button>}
          </div>
        </div>
      </li>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Boîte à idées" subtitle="Propose, vote, puis transforme les meilleures idées en tâches." />
      <form onSubmit={add} className="card mb-5 flex flex-col gap-2 p-4">
        <input className={inputCls} placeholder="Une idée (nom du produit, cible, stratégie…)" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre de l’idée" />
        <textarea className={inputCls} rows={2} placeholder="Explique en une ou deux phrases (facultatif)" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Détails" />
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className={primaryBtn + ' self-end'} disabled={!title.trim()}><Lightbulb size={15} /> Proposer</button>
      </form>
      {open.length === 0 && retained.length === 0 && <Empty>Aucune idée pour l’instant. Lance la première !</Empty>}
      <ul className="flex flex-col gap-3">{open.map((i) => card(i))}</ul>
      {retained.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-slate-400">Retenues</h2>
          <ul className="flex flex-col gap-3">{retained.map((i) => card(i, true))}</ul>
        </>
      )}
      {rejected.length > 0 && (
        <>
          <button className="mt-6 text-sm text-slate-500 underline" onClick={() => setShowRejected((v) => !v)}>{showRejected ? 'Masquer' : 'Voir'} les idées écartées ({rejected.length})</button>
          {showRejected && <ul className="mt-2 flex flex-col gap-3">{rejected.map((i) => card(i))}</ul>}
        </>
      )}
      {converting && (
        <Modal title="Retenir cette idée" onClose={() => setConverting(null)}>
          <ConvertForm idea={converting} projects={projects} onClose={() => setConverting(null)} onDone={refresh} />
        </Modal>
      )}
    </div>
  )
}

function ConvertForm({ idea, projects, onClose, onDone }: { idea: Idea; projects: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [project, setProject] = useState(projects[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  if (projects.length === 0) return <p className="text-sm">Crée d’abord un projet (bouton + dans le menu de gauche), puis reviens retenir cette idée.</p>
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null)
      const { error: err } = await supabase.rpc('idea_to_task', { p_idea: idea.id, p_project: project })
      setBusy(false)
      if (err) return setError(frenchError(err.message))
      await qc.invalidateQueries({ queryKey: ['tasks'] })
      onDone(); onClose()
    }}>
      <p className="text-sm">« <b>{idea.title}</b> » devient une tâche. Tu pourras ensuite lui donner une deadline et des responsables.</p>
      <label className="text-sm">Dans quel projet ?
        <select className={inputCls + ' mt-1'} value={project} onChange={(e) => setProject(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2"><button className={primaryBtn} disabled={busy}>Créer la tâche</button><button type="button" className={ghostBtn} onClick={onClose}>Annuler</button></div>
    </form>
  )
}
