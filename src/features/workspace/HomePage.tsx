import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMembers, useProfile, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useChannels } from '../../hooks/useChat'
import { useRecentMessages } from '../../hooks/useRecentMessages'
import { useFiles } from '../../hooks/useFiles'
import { formatDateTime, isOverdue, timeAgo } from '../../lib/dates'
import type { Profile, Task } from '../../lib/types'
import { useAuth } from '../auth/AuthProvider'
import TaskDialog from '../tasks/TaskDialog'
import FileLink from '../files/FileLink'

const TZ = 'Europe/Paris'
const dayKey = (d: Date | string | number) => new Date(d).toLocaleDateString('sv-SE', { timeZone: TZ })

function Card({ title, count, tone, children, to }: { title: string; count?: number; tone?: 'red'; children: ReactNode; to?: string }) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
      <h2 className={'mb-3 flex items-center gap-2 font-medium ' + (tone === 'red' ? 'text-red-600 dark:text-red-400' : '')}>
        {title}
        {count !== undefined && <span className={'rounded-full px-2 py-0.5 text-xs ' + (tone === 'red' && count > 0 ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300')}>{count}</span>}
        {to && <Link to={to} className="ml-auto text-xs font-normal text-indigo-600 hover:underline dark:text-indigo-400">Tout voir →</Link>}
      </h2>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-slate-400">{children}</p>

export default function HomePage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { session } = useAuth()
  const uid = session!.user.id
  const { data: profile } = useProfile()
  const { data: tasks = [] } = useTasks()
  const { data: projects = [] } = useProjects(ws)
  const { data: members } = useMembers(ws)
  const { data: channels = [] } = useChannels(ws)
  const { data: messages = [] } = useRecentMessages(6)
  const { data: files = [] } = useFiles({ workspaceId: ws })
  const [open, setOpen] = useState<Task | null>(null)

  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const project = (id: string) => projects.find((p) => p.id === id)

  const { today, week, overdue, upcoming } = useMemo(() => {
    const now = Date.now()
    const todayKey = dayKey(now)
    const open = tasks.filter((t) => t.status !== 'done' && t.due_at)
    const mine = open.filter((t) => t.task_assignees.some((a) => a.user_id === uid))
    const byDue = (a: Task, b: Task) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime()
    return {
      today: mine.filter((t) => !isOverdue(t) && dayKey(t.due_at!) === todayKey).sort(byDue),
      week: mine.filter((t) => dayKey(t.due_at!) > todayKey && new Date(t.due_at!).getTime() <= now + 7 * 864e5).sort(byDue),
      overdue: open.filter(isOverdue).sort(byDue),
      upcoming: open.filter((t) => !isOverdue(t)).sort(byDue).slice(0, 8),
    }
  }, [tasks, uid])

  const taskRow = (t: Task, showMine = false) => (
    <li key={t.id}>
      <button onClick={() => setOpen(t)} data-overdue={isOverdue(t)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-700">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: project(t.project_id)?.color }} />
        <span className="min-w-0 flex-1 truncate">{t.title}
          <span className="ml-2 text-xs text-slate-500">{project(t.project_id)?.name}</span>
          {showMine && t.task_assignees.some((a) => a.user_id === uid) && <span className="ml-2 rounded bg-indigo-100 px-1.5 text-xs text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">à moi</span>}
        </span>
        <span className={'shrink-0 text-xs ' + (isOverdue(t) ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500')}>{formatDateTime(t.due_at)}</span>
      </button>
    </li>
  )

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-semibold">Bonjour {profile?.first_name} 👋</h1>
      <p className="mt-1 text-sm text-slate-500">
        {today.length + week.length === 0 ? 'Rien d’urgent pour toi cette semaine.' : `${today.length} tâche${today.length > 1 ? 's' : ''} aujourd’hui, ${week.length} d’ici 7 jours.`}
        {overdue.length > 0 && <span className="ml-1 font-medium text-red-600 dark:text-red-400">{overdue.length} en retard dans l’équipe.</span>}
      </p>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Card title="Mes tâches du jour" count={today.length} to="/mes-taches">
          {today.length ? <ul>{today.map((t) => taskRow(t))}</ul> : <Empty>Aucune tâche à rendre aujourd'hui.</Empty>}
        </Card>
        <Card title="Mes tâches de la semaine" count={week.length} to="/mes-taches">
          {week.length ? <ul>{week.map((t) => taskRow(t))}</ul> : <Empty>Rien d'autre dans les 7 prochains jours.</Empty>}
        </Card>
        <Card title="En retard" count={overdue.length} tone="red">
          {overdue.length ? <ul>{overdue.slice(0, 8).map((t) => taskRow(t, true))}</ul> : <Empty>Aucune tâche en retard. 🎉</Empty>}
          {overdue.length > 8 && <p className="mt-1 text-xs text-slate-400">et {overdue.length - 8} autre(s)…</p>}
        </Card>
        <Card title="Prochaines deadlines (tous projets)" count={upcoming.length} to="/calendrier">
          {upcoming.length ? <ul>{upcoming.map((t) => taskRow(t, true))}</ul> : <Empty>Aucune deadline à venir.</Empty>}
        </Card>
        <Card title="Derniers messages" to="/chat">
          {messages.length ? (
            <ul className="space-y-1">
              {messages.map((m) => (
                <li key={m.id}>
                  <Link to={`/chat/${m.channel_id}`} className="block rounded-lg px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">
                    <span className="text-xs text-slate-500">#{channels.find((c) => c.id === m.channel_id)?.name ?? 'canal'} · {people.get(m.author_id)?.first_name ?? 'Quelqu’un'} · {timeAgo(m.created_at)}</span>
                    <span className="block truncate">{m.body || '📎 pièce jointe'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>Aucun message pour l'instant.</Empty>}
        </Card>
        <Card title="Fichiers récents" to="/fichiers">
          {files.length ? (
            <ul className="space-y-1">
              {files.slice(0, 5).map((f) => (
                <li key={f.id} className="flex items-center gap-2 px-2 py-1">
                  <span className="min-w-0 flex-1"><FileLink file={f} /></span>
                  <span className="shrink-0 text-xs text-slate-500">{people.get(f.uploaded_by ?? '')?.first_name ?? ''} · {timeAgo(f.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>Aucun fichier déposé.</Empty>}
        </Card>
      </div>
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
