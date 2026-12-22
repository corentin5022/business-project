import { useEffect, useRef, useState, type FormEvent, type MutableRefObject } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import type { Profile, Priority, Status, Task } from '../../lib/types'
import { FIELD_LABELS, assigneeDelta, changedColumns, fieldsFromTask, isDirty, rebase, toRow, type TaskFields } from '../../lib/taskForm'
import { tryWrite } from '../../lib/write'
import { PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS } from '../../lib/labels'
import { formatDateTime, fromInputValue } from '../../lib/dates'
import { blockedMessage, unfinishedPrerequisites } from '../../lib/taskRules'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { useComments, useDeadlineHistory, useDependencies, useSubtasks, useTask, useTasks } from '../../hooks/useProjects'
import { useAuth } from '../auth/AuthProvider'
import { useWorkspace } from '../../hooks/useData'
import FilesPanel from '../files/FilesPanel'
import CanvaPanel from '../canva/CanvaPanel'
import Modal from '../../components/ui/Modal'
import PartsPanel from './PartsPanel'
import { useAbsences } from '../../hooks/useExtras'
import { REASON_LABELS, absentOn, dayKey, type Absence } from '../../lib/absences'
import { BlockedSection, ReminderSection } from './TaskExtras'

type Props = {
  taskId: string | null // null = nouvelle tâche
  projectId: string
  people: Map<string, Profile>
  onClose: () => void
}

// Ce qui n'est pas encore enregistré (formulaire, commentaire ou sous-tâche en cours de frappe).
type Drafts = { form: boolean; side: boolean }

export default function TaskDialog(props: Props) {
  const { data: task, isLoading } = useTask(props.taskId)
  const title = props.taskId ? 'Tâche' : 'Nouvelle tâche'
  const drafts = useRef<Drafts>({ form: false, side: false })
  const close = () => {
    if ((drafts.current.form || drafts.current.side) && !window.confirm('Fermer sans enregistrer ? Ce que tu as écrit sera perdu.')) return
    props.onClose()
  }
  return (
    <Modal title={title} onClose={close} wide>
      {props.taskId && isLoading ? <p>Chargement…</p> : <TaskForm key={task?.id ?? 'new'} task={task} drafts={drafts} {...props} />}
    </Modal>
  )
}

function TaskForm({ task, projectId, people, onClose, drafts }: Props & { task: Task | undefined; drafts: MutableRefObject<Drafts> }) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: projectTasks = [] } = useTasks(projectId)
  const { data: deps = [] } = useDependencies()

  // « base » = dernière version connue de la tâche, « form » = ce qui est à l'écran.
  const [base, setBase] = useState<TaskFields>(() => fieldsFromTask(task))
  const [form, setForm] = useState<TaskFields>(base)
  const [conflicts, setConflicts] = useState<(keyof TaskFields)[]>([])
  const set = <K extends keyof TaskFields>(k: K, v: TaskFields[K]) => setForm((f) => ({ ...f, [k]: v }))
  const { title: titleV, description, start, due, priority, status, repeat } = form
  const assignees = new Set(form.assignees)
  const { data: wsInfo } = useWorkspace()
  const { data: absences = [] } = useAbsences(wsInfo?.workspace.id)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Un collègue a modifié la tâche pendant qu'elle est ouverte : on met à jour ce que je n'ai pas touché.
  const remoteKey = JSON.stringify(fieldsFromTask(task))
  useEffect(() => {
    if (!task || remoteKey === JSON.stringify(base)) return
    const remote = JSON.parse(remoteKey) as TaskFields
    const next = rebase(base, form, remote)
    setForm(next.form)
    setBase(remote)
    setConflicts((c) => [...new Set([...c, ...next.conflicts])])
  }, [remoteKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { drafts.current.form = isDirty(base, form) })
  useEffect(() => () => { drafts.current.form = false }, [drafts])

  const refresh = () => qc.invalidateQueries({ predicate: (q) => !['profile', 'workspace', 'members'].includes(String(q.queryKey[0])) })

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (start && due && new Date(due) < new Date(start + 'T00:00:00')) return setError("La deadline doit être après la date de début.")
    const changed = changedColumns(base, form)
    if (task && changed.status) {
      const msg = blockedMessage(changed.status, unfinishedPrerequisites(task.id, deps, projectTasks))
      if (msg) return setError(msg)
    }
    setBusy(true)
    const fail = (message: string) => { setBusy(false); setError(frenchError(message)) }
    let id = task?.id
    if (task) {
      if (Object.keys(changed).length) {
        const { error } = await supabase.from('tasks').update(changed).eq('id', task.id)
        if (error) return fail(error.message)
      }
    } else {
      const { data, error } = await supabase.from('tasks').insert({ ...toRow(form), project_id: projectId, created_by: uid }).select('id').single()
      if (error) return fail(error.message)
      id = data.id
    }
    const { add, remove } = assigneeDelta(task ? base : fieldsFromTask(undefined), form)
    if (add.length) {
      // « ignoreDuplicates » : si un collègue vient d'ajouter la même personne, ce n'est pas une erreur.
      const r = await supabase.from('task_assignees').upsert(add.map((u) => ({ task_id: id!, user_id: u })), { onConflict: 'task_id,user_id', ignoreDuplicates: true })
      if (r.error) return fail(r.error.message)
    }
    if (remove.length) {
      const r = await supabase.from('task_assignees').delete().eq('task_id', id!).in('user_id', remove)
      if (r.error) return fail(r.error.message)
    }
    setBusy(false)
    drafts.current.form = false
    await refresh()
    onClose()
  }

  async function remove() {
    if (!task || !confirm('Supprimer cette tâche définitivement ?')) return
    const { error } = await supabase.from('tasks').delete().eq('id', task.id)
    if (error) return setError(frenchError(error.message))
    await refresh()
    onClose()
  }

  const dueDay = due ? dayKey(fromInputValue(due)!) : null
  const absentToday = dueDay ? absentOn(absences, dueDay) : new Map<string, Absence>()
  const absentNames = [...assignees].filter((id) => absentToday.has(id)).map((id) => {
    const p = people.get(id); const a = absentToday.get(id)!
    return (p?.first_name ?? 'Quelqu’un') + ' (' + REASON_LABELS[a.reason].toLowerCase() + ')'
  })
  const toggle = (id: string) => set('assignees', assignees.has(id) ? form.assignees.filter((x) => x !== id) : [...form.assignees, id].sort())

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
      <form onSubmit={save} className="flex flex-col gap-3">
        <input className={inputCls + ' text-lg font-medium'} placeholder="Titre de la tâche" required autoFocus
          value={titleV} onChange={(e) => set('title', e.target.value)} />
        <textarea className={inputCls} rows={4} placeholder="Description" value={description} onChange={(e) => set('description', e.target.value)} />
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <label className="text-sm">Début
            <input type="date" className={inputCls} value={start} onChange={(e) => set('start', e.target.value)} /></label>
          <label className="text-sm">Deadline (date + heure)
            <input type="datetime-local" className={inputCls} value={due} onChange={(e) => set('due', e.target.value)} /></label>
          <label className="text-sm">Priorité
            <select className={inputCls} value={priority} onChange={(e) => set('priority', e.target.value as Priority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</select></label>
          <label className="text-sm">Statut
            <select className={inputCls} value={status} onChange={(e) => set('status', e.target.value as Status)}>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></label>
          <label className="text-sm">Répéter
            <select className={inputCls} value={repeat} onChange={(e) => set('repeat', e.target.value)} aria-label="Répéter la tâche">
              <option value="">Jamais</option><option value="weekly">Chaque semaine</option><option value="biweekly">Toutes les 2 semaines</option><option value="monthly">Chaque mois</option></select>
            {repeat && !due && <span className="mt-1 block text-xs text-amber-600 dark:text-amber-400">Ajoute une deadline pour que la tâche se répète.</span>}
            {repeat && due && <span className="mt-1 block text-xs text-slate-500">La suivante est créée quand celle-ci est terminée.</span>}</label>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm">Responsables</legend>
          <div className="flex flex-wrap gap-2">
            {[...people.values()].map((p) => (
              <label key={p.id} className={'cursor-pointer rounded-full border px-3 py-1 text-sm ' +
                (assignees.has(p.id) ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'border-slate-300 dark:border-slate-600')}>
                <input type="checkbox" className="sr-only" checked={assignees.has(p.id)} onChange={() => toggle(p.id)} />
                {p.first_name} {p.last_name}{absentToday.has(p.id) && <span title="Peu disponible à la deadline"> 🌴</span>}
              </label>
            ))}
          </div>
        </fieldset>
        {absentNames.length > 0 && (
          <p role="status" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">⚠️ {absentNames.join(', ')} {absentNames.length > 1 ? 'seront peu disponibles' : 'sera peu disponible'} à cette deadline.</p>
        )}
        {conflicts.length > 0 && (
          <p role="status" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">⚠️ Quelqu’un vient aussi de modifier {conflicts.map((k) => FIELD_LABELS[k]).join(', ')}. Si tu enregistres, ta version remplace la sienne.</p>
        )}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex items-center gap-2">
          <button className={primaryBtn} disabled={busy}>{task ? 'Enregistrer' : 'Créer la tâche'}</button>
          <button type="button" className={ghostBtn} onClick={onClose}>Annuler</button>
          {task && <button type="button" onClick={remove} className="ml-auto text-sm text-red-600 hover:underline">Supprimer</button>}
        </div>
      </form>

      {task ? <Side task={task} projectTasks={projectTasks} deps={deps} people={people} refresh={refresh} drafts={drafts} />
        : <p className="text-sm text-slate-500">Les sous-tâches, dépendances et commentaires seront disponibles après la création.</p>}
    </div>
  )
}

function Side({ task, projectTasks, deps, people, refresh, drafts }: {
  task: Task
  projectTasks: Task[]
  deps: { task_id: string; depends_on_task_id: string }[]
  people: Map<string, Profile>
  refresh: () => Promise<unknown>
  drafts: MutableRefObject<Drafts>
}) {
  const { session } = useAuth()
  const { data: wsInfo } = useWorkspace()
  const { data: subtasks = [] } = useSubtasks(task.id)
  const { data: comments = [] } = useComments(task.id)
  const { data: history = [] } = useDeadlineHistory(task.id)
  const [newSub, setNewSub] = useState('')
  const [comment, setComment] = useState('')
  const [depError, setDepError] = useState<string | null>(null)
  useEffect(() => { drafts.current.side = !!(newSub.trim() || comment.trim()) })
  useEffect(() => () => { drafts.current.side = false }, [drafts])
  const name = (id: string | null) => (id && people.get(id) ? people.get(id)!.first_name : 'Quelqu’un')
  const myDeps = deps.filter((d) => d.task_id === task.id)
  const candidates = projectTasks.filter((t) => t.id !== task.id && !myDeps.some((d) => d.depends_on_task_id === t.id))

  const sec = 'border-t border-slate-200 pt-3 dark:border-slate-700'
  return (
    <aside className="flex flex-col gap-4 text-sm">
      <PartsPanel task={task} people={people} />
      <section className={task.task_assignees.length ? sec : ''}>
        <h3 className="mb-1 font-medium">Sous-tâches</h3>
        {subtasks.map((s) => (
          <div key={s.id} className="flex items-center gap-2 py-0.5">
            <input type="checkbox" checked={s.done} aria-label={s.title}
              onChange={async (e) => { await tryWrite(supabase.from('subtasks').update({ done: e.target.checked }).eq('id', s.id)); refresh() }} />
            <span className={s.done ? 'line-through opacity-60' : ''}>{s.title}</span>
            <button className="ml-auto text-slate-400 hover:text-red-600" aria-label="Supprimer la sous-tâche"
              onClick={async () => { await tryWrite(supabase.from('subtasks').delete().eq('id', s.id)); refresh() }}>✕</button>
          </div>
        ))}
        <form className="mt-1 flex gap-1" onSubmit={async (e) => {
          e.preventDefault()
          if (!newSub.trim()) return
          if (!(await tryWrite(supabase.from('subtasks').insert({ task_id: task.id, title: newSub.trim() })))) return // le texte reste dans la case
          setNewSub(''); refresh()
        }}>
          <input className={inputCls} placeholder="Ajouter…" value={newSub} onChange={(e) => setNewSub(e.target.value)} />
        </form>
      </section>

      {wsInfo && (
        <section className={sec}>
          <h3 className="mb-1 font-medium">Fichiers</h3>
          <FilesPanel workspaceId={wsInfo.workspace.id} projectId={task.project_id} taskId={task.id} people={people} isAdmin={wsInfo.role === 'admin'} compact />
        </section>
      )}

      {wsInfo && (
        <section className={sec}>
          <h3 className="mb-1 font-medium">Designs Canva</h3>
          <CanvaPanel workspaceId={wsInfo.workspace.id} projectId={task.project_id} taskId={task.id} isAdmin={wsInfo.role === 'admin'} compact />
        </section>
      )}

      <BlockedSection task={task} people={people} refresh={refresh} sec={sec} />
      <ReminderSection task={task} workspaceId={wsInfo?.workspace.id} sec={sec} />

      <section className={sec}>
        <h3 className="mb-1 font-medium">Dépend de</h3>
        {myDeps.map((d) => {
          const t = projectTasks.find((x) => x.id === d.depends_on_task_id)
          return (
            <div key={d.depends_on_task_id} className="flex items-center gap-2 py-0.5">
              <span className={t?.status === 'done' ? 'line-through opacity-60' : ''}>{t?.title ?? '…'}</span>
              <button className="ml-auto text-slate-400 hover:text-red-600" aria-label="Retirer la dépendance"
                onClick={async () => { await tryWrite(supabase.from('task_dependencies').delete().match({ task_id: task.id, depends_on_task_id: d.depends_on_task_id })); refresh() }}>✕</button>
            </div>
          )
        })}
        <select className={inputCls} value="" aria-label="Ajouter une dépendance" onChange={async (e) => {
          if (!e.target.value) return
          setDepError(null)
          const { error } = await supabase.from('task_dependencies').insert({ task_id: task.id, depends_on_task_id: e.target.value })
          if (error) setDepError(frenchError(error.message)); else refresh()
        }}>
          <option value="">+ Ajouter une tâche prérequise</option>
          {candidates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        {depError && <p role="alert" className="mt-1 text-red-600">{depError}</p>}
      </section>

      <section className={sec}>
        <h3 className="mb-1 font-medium">Historique des deadlines</h3>
        {history.length === 0 && <p className="text-slate-400">Aucune modification.</p>}
        <ul data-testid="deadline-history" className="flex flex-col gap-2">
          {history.map((h) => (
            <li key={h.id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
              <p className="text-xs text-slate-500">{name(h.changed_by)} · {formatDateTime(h.changed_at)}{h.source === 'gantt' ? ' · Gantt' : ''}</p>
              {h.old_due_at !== h.new_due_at && <p>{formatDateTime(h.old_due_at)} → <b>{formatDateTime(h.new_due_at)}</b></p>}
              {h.old_start !== h.new_start && <p>Début : {h.old_start ?? '—'} → <b>{h.new_start ?? '—'}</b></p>}
            </li>
          ))}
        </ul>
      </section>

      <section className={sec}>
        <h3 className="mb-1 font-medium">Commentaires</h3>
        <ul className="flex flex-col gap-2">
          {comments.map((c) => (
            <li key={c.id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
              <p className="text-xs text-slate-500">{name(c.author_id)} · {formatDateTime(c.created_at)}</p>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
        </ul>
        <form className="mt-2 flex flex-col gap-1" onSubmit={async (e) => {
          e.preventDefault()
          if (!comment.trim()) return
          if (!(await tryWrite(supabase.from('task_comments').insert({ task_id: task.id, author_id: session!.user.id, body: comment.trim() })))) return // le commentaire reste écrit
          setComment(''); refresh()
        }}>
          <textarea className={inputCls} rows={2} placeholder="Écrire un commentaire…" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button className={ghostBtn + ' self-end'}>Commenter</button>
        </form>
      </section>
    </aside>
  )
}
