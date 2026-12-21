import { useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { GanttRow, PopupContext } from 'frappe-gantt'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import type { Dependency, Profile, Project, Task } from '../../lib/types'
import { STATUSES, STATUS_LABELS } from '../../lib/labels'
import { formatDate, formatDateTime, isOverdue } from '../../lib/dates'
import GanttChart, { type ViewMode } from './GanttChart'
import { useCalendarEvents } from '../../hooks/useCalendarEvents'
import { dayKey } from '../../lib/absences'
import { CirclePlus, Flag } from 'lucide-react'
import GanttAddDialog, { type GanttAddMode } from './GanttAddDialog'

const STATUS_COLORS: Record<Task['status'], string> = {
  todo: '#64748b', in_progress: '#2563eb', in_review: '#d97706', done: '#16a34a',
}
const PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316']
const NO_ONE = '#94a3b8'

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

export default function GanttPanel({ projects, tasks, deps, people, onOpenTask }: {
  projects: Project[]
  tasks: Task[]
  deps: Dependency[]
  people: Map<string, Profile>
  onOpenTask: (task: Task) => void
}) {
  const qc = useQueryClient()
  const [view, setView] = useState<ViewMode>('Week')
  const [colorBy, setColorBy] = useState<'status' | 'assignee'>('status')
  const [message, setMessage] = useState<string | null>(null)
  const [adding, setAdding] = useState<GanttAddMode | null>(null)
  const { data: events = [] } = useCalendarEvents(projects[0]?.workspace_id)
  const milestones = useMemo(() => events.filter((e) => e.is_milestone), [events])

  const memberColor = useMemo(() => new Map([...people.keys()].map((id, i) => [id, PALETTE[i % PALETTE.length]])), [people])
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const startOf = (t: Task) => t.start_date ?? ymd(new Date(t.due_at!))

  const { rows, undated } = useMemo(() => {
    const rows: GanttRow[] = []
    const undated: Task[] = []
    for (const m of milestones) {
      const d = dayKey(m.starts_at)
      rows.push({ id: `m:${m.id}`, name: `◆ ${m.title}`, start: d, end: d, progress: 0, dependencies: [], color: '#d97706', custom_class: 'milestone' })
    }
    for (const p of projects) {
      const mine = tasks.filter((t) => t.project_id === p.id)
      const done = mine.filter((t) => t.status === 'done').length
      if (p.end_date) {
        const start = p.start_date && p.start_date <= p.end_date ? p.start_date : p.end_date
        rows.push({
          id: `p:${p.id}`, name: p.start_date ? `📁 ${p.name}` : `🏁 ${p.name} — rendu final`, start, end: p.end_date,
          progress: mine.length ? (done / mine.length) * 100 : 0, dependencies: [], color: p.color, custom_class: 'summary',
        })
      }
      for (const t of mine.filter((x) => x.due_at).sort((a, b) => startOf(a).localeCompare(startOf(b)))) {
        const end = ymd(new Date(t.due_at!))
        const start = startOf(t) <= end ? startOf(t) : end
        const sub = t.subtasks.length ? (t.subtasks.filter((s) => s.done).length / t.subtasks.length) * 100 : 0
        const color = colorBy === 'status'
          ? STATUS_COLORS[t.status]
          : memberColor.get(t.task_assignees[0]?.user_id ?? '') ?? NO_ONE
        rows.push({
          id: t.id, name: t.title, start, end, progress: t.status === 'done' ? 100 : sub,
          dependencies: deps.filter((d) => d.task_id === t.id).map((d) => d.depends_on_task_id).filter((id) => taskById.get(id)?.due_at),
          color, custom_class: isOverdue(t) ? 'overdue' : '',
        })
      }
      undated.push(...mine.filter((t) => !t.due_at && t.status !== 'done'))
    }
    return { rows, undated }
  }, [projects, tasks, deps, colorBy, memberColor, taskById, milestones])

  function fillPopup(ctx: PopupContext) {
    const t = taskById.get(ctx.task.id)
    const ms = ctx.task.id.startsWith('m:') ? milestones.find((x) => 'm:' + x.id === ctx.task.id) : null
    if (ms) {
      ctx.get_title().textContent = ms.title
      ctx.get_subtitle().textContent = 'Jalon'
      ctx.set_details(`Le ${esc(formatDate(dayKey(ms.starts_at)))}${ms.note ? '<br/>' + esc(ms.note) : ''}<br/><i>À modifier depuis le calendrier</i>`)
      return
    }
    if (!t) {
      const p = projectById.get(ctx.task.id.slice(2))
      ctx.get_title().textContent = p?.name ?? ''
      ctx.get_subtitle().textContent = 'Projet'
      ctx.set_details(`Du ${esc(formatDate(p?.start_date ?? null))} au ${esc(formatDate(p?.end_date ?? null))} (rendu final)`)
      return
    }
    ctx.get_title().textContent = t.title
    ctx.get_subtitle().textContent = `${projectById.get(t.project_id)?.name ?? ''} · ${STATUS_LABELS[t.status]}`
    const who = t.task_assignees.map((a) => people.get(a.user_id)?.first_name).filter(Boolean).join(', ') || 'personne'
    ctx.set_details(`Deadline : ${esc(formatDateTime(t.due_at))}<br/>Responsables : ${esc(who)}<br/><i>Double-clic pour ouvrir</i>`)
  }

  // frappe-gantt peut signaler plusieurs fois un même glissement : on n'enregistre que le dernier (une seule ligne d'historique).
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  function onDateChange(id: string, start: Date, end: Date) {
    clearTimeout(pending.current.get(id))
    pending.current.set(id, setTimeout(() => { pending.current.delete(id); void commitDateChange(id, start, end) }, 400))
  }

  async function commitDateChange(id: string, start: Date, end: Date) {
    setMessage(null)
    const t = taskById.get(id)
    const revert = () => qc.invalidateQueries({ queryKey: ['tasks'] })
    if (!t || !t.due_at) { setMessage(id.startsWith('m:') ? 'Un jalon se modifie depuis le calendrier (événement important).' : 'Les lignes de projet ne se déplacent pas ici : modifie le projet.'); return revert() }
    const newStart = ymd(start)
    const newEnd = ymd(end)
    // Règles de dépendance : un prérequis doit être fini avant le début de la tâche qui en dépend.
    for (const d of deps.filter((x) => x.task_id === id)) {
      const pre = taskById.get(d.depends_on_task_id)
      if (pre?.due_at && newStart < ymd(new Date(pre.due_at)))
        { setMessage(`« ${t.title} » ne peut pas commencer avant la fin de « ${pre.title} » (${formatDate(ymd(new Date(pre.due_at)))}).`); return revert() }
    }
    for (const d of deps.filter((x) => x.depends_on_task_id === id)) {
      const next = taskById.get(d.task_id)
      if (next && next.due_at && startOf(next) < newEnd)
        { setMessage(`« ${next.title} » dépend de « ${t.title} » : elle ne peut pas commencer avant le ${formatDate(newEnd)}.`); return revert() }
    }
    // on garde l'heure de la deadline, on change seulement le jour
    const old = new Date(t.due_at)
    const due = new Date(end.getFullYear(), end.getMonth(), end.getDate(), old.getHours(), old.getMinutes())
    const { error } = await supabase.rpc('move_task_dates', { p_task: id, p_start: newStart, p_due: due.toISOString() })
    if (error) setMessage(frenchError(error.message))
    await qc.invalidateQueries({ predicate: (q) => !['profile', 'workspace', 'members'].includes(String(q.queryKey[0])) })
  }

  const btn = (active: boolean) =>
    'rounded-lg px-3 py-1.5 text-sm ' + (active ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-700')

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">Zoom</span>
        {(['Day', 'Week', 'Month'] as ViewMode[]).map((v) => (
          <button key={v} className={btn(view === v)} aria-pressed={view === v} onClick={() => setView(v)}>
            {{ Day: 'Jour', Week: 'Semaine', Month: 'Mois' }[v]}
          </button>
        ))}
        <span className="ml-4 text-sm text-slate-500">Couleur</span>
        <button className={btn(colorBy === 'status')} aria-pressed={colorBy === 'status'} onClick={() => setColorBy('status')}>par statut</button>
        <button className={btn(colorBy === 'assignee')} aria-pressed={colorBy === 'assignee'} onClick={() => setColorBy('assignee')}>par responsable</button>
        {projects.length > 0 && (
          <span className="ml-auto flex gap-2">
            <button className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700" onClick={() => setAdding('part')}><CirclePlus size={15} />Partie</button>
            <button className="flex items-center gap-1.5 rounded-lg border border-amber-500 px-3 py-1.5 text-sm font-medium text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10" onClick={() => setAdding('milestone')}><Flag size={15} />Jalon</button>
          </span>
        )}
      </div>
      <div className="mb-3 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
        {colorBy === 'status'
          ? STATUSES.map((s) => <span key={s} className="flex items-center gap-1"><i className="h-3 w-3 rounded" style={{ background: STATUS_COLORS[s] }} />{STATUS_LABELS[s]}</span>)
          : [...people.values()].map((p) => <span key={p.id} className="flex items-center gap-1"><i className="h-3 w-3 rounded" style={{ background: memberColor.get(p.id) }} />{p.first_name}</span>)}
        <span className="flex items-center gap-1"><i className="h-3 w-3 rounded border-2 border-red-600" />En retard</span>
      </div>
      {message && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{message}</p>}

      <GanttChart rows={rows} viewMode={view} fillPopup={fillPopup} onDateChange={onDateChange}
        onOpen={(id) => { const t = taskById.get(id); if (t) onOpenTask(t) }} />

      {adding && <GanttAddDialog mode={adding} projects={projects} tasks={tasks} people={people} workspaceId={projects[0].workspace_id} onClose={() => setAdding(null)} />}

      {undated.length > 0 && (
        <p className="mt-3 text-sm text-slate-500">
          {undated.length} tâche(s) sans deadline, non affichée(s) :{' '}
          {undated.slice(0, 8).map((t, i) => (
            <span key={t.id}>{i > 0 && ', '}<button className="underline" onClick={() => onOpenTask(t)}>{t.title}</button></span>
          ))}
        </p>
      )}
    </div>
  )
}
