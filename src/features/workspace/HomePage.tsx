import { Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CalendarCheck, CalendarRange, Gauge } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { backupIsStale, listBackups } from '../../lib/backups'
import { useMembers, useProfile, type WorkspaceInfo } from '../../hooks/useData'
import { useDependencies, useProjects, useTasks } from '../../hooks/useProjects'
import { useChannels } from '../../hooks/useChat'
import { useRecentMessages } from '../../hooks/useRecentMessages'
import { useFiles } from '../../hooks/useFiles'
import { isOverdue, timeAgo } from '../../lib/dates'
import { projectStats } from '../../lib/health'
import type { Profile, Task } from '../../lib/types'
import { useAuth } from '../auth/AuthProvider'
import { lazyRetry } from '../../lib/lazyRetry'
import TaskRow from '../tasks/TaskRow'
import FileLink from '../files/FileLink'
import Avatar from '../../components/layout/Avatar'
import { useSchedule } from '../../hooks/useSchedule'
import { useCalendarEvents } from '../../hooks/useCalendarEvents'
import { useActivity } from '../../hooks/useActivity'
import { useAbsences } from '../../hooks/useExtras'
import { REASON_LABELS, dayKey as absDay, rangeLabel, upcomingAbsences } from '../../lib/absences'
import ActivityRow from './ActivityRow'
import { slotDay, slotDayLabel, slotTime } from '../../lib/schedule'
import { BP_DATES, countdownLabel, daysUntil } from '../../lib/bp'
import { Empty, HealthBadge, PageHeader, ProgressBar, Section, Stat } from '../../components/ui'

const TaskDialog = lazyRetry(() => import('../tasks/TaskDialog'))

const TZ = 'Europe/Paris'
const dayKey = (d: Date | string | number) => new Date(d).toLocaleDateString('sv-SE', { timeZone: TZ })
const moreLink = 'font-medium text-indigo-600 hover:underline dark:text-indigo-300'

export default function HomePage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { session } = useAuth()
  const uid = session!.user.id
  const { data: profile } = useProfile()
  const { data: sched } = useSchedule()
  const { data: marks = [] } = useCalendarEvents(ws)
  const { data: activity = [] } = useActivity(ws, 6)
  const { data: tasks = [] } = useTasks()
  const { data: absences = [] } = useAbsences(ws)
  const backups = useQuery({ queryKey: ['backups', ws], queryFn: () => listBackups(ws), enabled: info.role === 'admin', retry: false, staleTime: 5 * 60_000 })
  const { data: deps = [] } = useDependencies()
  const { data: projects = [] } = useProjects(ws)
  const { data: members } = useMembers(ws)
  const { data: channels = [] } = useChannels(ws)
  const { data: messages = [] } = useRecentMessages(5)
  const { data: files = [] } = useFiles({ workspaceId: ws })
  const [open, setOpen] = useState<Task | null>(null)

  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const project = (id: string) => projects.find((p) => p.id === id)

  const d = useMemo(() => {
    const now = Date.now(), todayKey = dayKey(now)
    const openT = tasks.filter((t) => t.status !== 'done')
    const mine = openT.filter((t) => t.task_assignees.some((a) => a.user_id === uid))
    const byDue = (a: Task, b: Task) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity)
    const late = openT.filter(isOverdue).sort(byDue)
    const today = mine.filter((t) => t.due_at && !isOverdue(t) && dayKey(t.due_at) === todayKey).sort(byDue)
    const week = mine.filter((t) => t.due_at && dayKey(t.due_at) > todayKey && new Date(t.due_at).getTime() <= now + 7 * 864e5).sort(byDue)
    const focus = [...mine.filter(isOverdue).sort(byDue), ...today, ...week]
    const lateOthers = late.filter((t) => !t.task_assignees.some((a) => a.user_id === uid))
    const upcoming = openT.filter((t) => t.due_at && !isOverdue(t)).sort(byDue).slice(0, 6)
    const blocked = openT.filter((t) => t.blocked_reason)
    const done = tasks.length - openT.length
    return { late, today, week, focus, lateOthers, upcoming, blocked, done, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 }
  }, [tasks, uid])

  const row = (t: Task, showProject = true) => (
    <TaskRow key={t.id} task={t} project={project(t.project_id)} people={people} deps={deps} allTasks={tasks} onOpen={() => setOpen(t)} showProject={showProject} />
  )

  const dateLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  const myLate = d.focus.filter(isOverdue).length
  const teamOpen = tasks.filter((t) => t.status !== 'done').length
  const summary = d.focus.length === 0
    ? tasks.length === 0 ? 'Aucune tâche pour l’instant : crée un projet puis ta première tâche.'
      : teamOpen === 0 ? 'Toutes les tâches de l’équipe sont terminées. Bravo !'
      : `Rien d’urgent pour toi. L’équipe a ${teamOpen} tâche${teamOpen > 1 ? 's' : ''} en cours.`
    : `${d.focus.length} tâche${d.focus.length > 1 ? 's' : ''} à traiter${myLate ? `, dont ${myLate} en retard` : ''}.`

  return (
    <div className="max-w-6xl">
      <PageHeader eyebrow={dateLabel} title={`Bonjour ${profile?.first_name ?? ''}`} subtitle={summary} />

      {info.role === 'admin' && backups.data && backupIsStale(backups.data) && (
        <Link to="/equipe" role="alert" className="mb-4 block rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200">
          Aucune sauvegarde récente de l’espace. <span className="font-medium underline">Ouvre « Équipe » pour en faire une.</span>
        </Link>
      )}

      {(() => {
        const w = daysUntil(BP_DATES.written), s = daysUntil(BP_DATES.defense)
        if (s < 0) return null
        const next = w >= 0 ? { label: 'rendu écrit', d: w } : { label: 'soutenance', d: s }
        const tone = next.d <= 3 ? 'bg-red-50 text-red-800 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-200' : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-200'
        return (
          <Link to="/dossier" className={'mb-4 flex flex-wrap items-center gap-x-3 rounded-xl px-4 py-3 text-sm ' + tone}>
            <span className="tnum text-lg font-bold">{next.d === 0 ? 'Aujourd’hui' : `J-${next.d}`}</span>
            <span>avant le <b>{next.label}</b> ({countdownLabel(next.d)}){w >= 0 && s >= 0 ? <> · soutenance dans {s} jours</> : null}</span>
            <span className="ml-auto font-medium underline">Ouvrir le dossier</span>
          </Link>
        )
      })()}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="En retard" value={d.late.length} tone={d.late.length ? 'red' : 'green'} icon={<AlertTriangle size={14} />} hint={d.late.length ? `${d.late.length - d.lateOthers.length} à toi · ${d.lateOthers.length} équipe` : 'Rien en retard'} />
        <Stat label="Aujourd’hui" value={d.today.length} tone={d.today.length ? 'amber' : undefined} icon={<CalendarCheck size={14} />} hint="mes échéances du jour" />
        <Stat label="7 prochains jours" value={d.week.length} icon={<CalendarRange size={14} />} hint="mes échéances à venir" />
        <Stat label="Avancement global" value={<>{d.pct}<span className="text-lg font-semibold text-slate-400"> %</span></>} tone="brand" icon={<Gauge size={14} />} hint={`${d.done} / ${tasks.length} tâches faites`} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          <Section title="Mon focus" count={d.focus.length} action={<Link to="/mes-taches" className={moreLink}>Tout voir</Link>}>
            {d.focus.length ? d.focus.slice(0, 8).map((t) => row(t)) : <Empty>Aucune tâche urgente. Profites-en pour avancer sur la suite 🙂</Empty>}
            {d.focus.length > 8 && <p className="px-3 pt-1 text-xs text-slate-400">et {d.focus.length - 8} autre(s)…</p>}
          </Section>

          {d.lateOthers.length > 0 && (
            <Section title={<span className="text-red-600 dark:text-red-400">En retard dans l’équipe</span>} count={d.lateOthers.length}>
              {d.lateOthers.slice(0, 5).map((t) => row(t))}
            </Section>
          )}

          {d.blocked.length > 0 && (
            <Section title={<span className="text-red-600 dark:text-red-400">🚧 Tâches bloquées</span>} count={d.blocked.length}>
              {d.blocked.slice(0, 5).map((t) => (
                <div key={t.id}>{row(t)}<p className="-mt-1 truncate px-3 pb-1.5 pl-11 text-xs text-slate-500">« {t.blocked_reason} »</p></div>
              ))}
            </Section>
          )}

          <Section title="Prochaines échéances de l’équipe" action={<Link to="/calendrier" className={moreLink}>Calendrier</Link>}>
            {d.upcoming.length ? d.upcoming.map((t) => row(t)) : <Empty>Aucune échéance à venir.</Empty>}
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {(() => {
            const soon = upcomingAbsences(absences, absDay(Date.now())).filter((a) => a.starts_on <= absDay(Date.now() + 14 * 864e5)).slice(0, 5)
            if (!soon.length) return null
            return (
              <Section title="🌴 Peu disponibles bientôt" action={<Link to="/equipe" className={moreLink}>Équipe</Link>}>
                <ul className="flex flex-col gap-1">
                  {soon.map((a) => (
                    <li key={a.id} className="flex gap-3 rounded-lg px-3 py-1.5 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium">{people.get(a.user_id)?.first_name ?? 'Quelqu’un'}</span>
                      <span className="shrink-0 text-slate-500">{REASON_LABELS[a.reason]} · {rangeLabel(a)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )
          })()}
          {(() => {
            const next = marks.filter((e) => new Date(e.ends_at ?? e.starts_at).getTime() >= Date.now() - (e.all_day ? 86400_000 : 0)).slice(0, 4)
            if (!next.length) return null
            return (
              <Section title="Événements importants" action={<Link to="/calendrier" className={moreLink}>Calendrier</Link>}>
                <ul className="flex flex-col gap-1">
                  {next.map((e) => (
                    <li key={e.id} className="flex gap-3 rounded-lg px-3 py-1.5 text-sm">
                      <span className="w-28 shrink-0 text-slate-500 dark:text-slate-400"><span className="block first-letter:uppercase">{slotDayLabel(e.starts_at)}</span>{!e.all_day && <span className="tnum text-xs">{slotTime(e.starts_at)}</span>}</span>
                      <span className="min-w-0 truncate font-medium">★ {e.title}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )
          })()}
          {sched?.configured && !sched.error && (() => {
            const today = slotDay(new Date().toISOString())
            const upcoming = sched.events.filter((e) => new Date(e.end ?? e.start).getTime() >= Date.now())
            if (!upcoming.length) return null
            const day = slotDay(upcoming[0].start)
            const list = upcoming.filter((e) => slotDay(e.start) === day).slice(0, 6)
            return (
              <Section title={day === today ? 'Cours aujourd’hui' : 'Prochains cours'} action={<Link to="/calendrier" className={moreLink}>Calendrier</Link>}>
                {day !== today && <p className="px-3 pb-1 text-xs first-letter:uppercase text-slate-400">{slotDayLabel(upcoming[0].start)}</p>}
                <ul className="flex flex-col gap-1">
                  {list.map((e) => (
                    <li key={e.id} className="flex gap-3 rounded-lg px-3 py-1.5 text-sm">
                      <span className="tnum w-24 shrink-0 text-slate-500 dark:text-slate-400">{e.allDay ? 'Journée' : slotTime(e.start) + ' – ' + (e.end ? slotTime(e.end) : '')}</span>
                      <span className="min-w-0"><span className="block truncate font-medium">{e.title}</span>{e.location && <span className="block truncate text-xs text-slate-400">{e.location}</span>}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )
          })()}
          {activity.length > 0 && (
            <Section title="Fil d’actualité" action={<Link to="/actualite" className={moreLink}>Tout voir</Link>}>
              <ul>{activity.slice(0, 5).map((i) => <ActivityRow key={i.id} item={i} people={people} />)}</ul>
            </Section>
          )}
          <Section title="Santé des projets" count={projects.length}>
            <div className="flex flex-col gap-1">
              {projects.map((p) => {
                const s = projectStats(p, tasks.filter((t) => t.project_id === p.id))
                const left = s.daysLeft
                return (
                  <Link key={p.id} to={`/projets/${p.id}`} className="block rounded-xl px-3 py-2.5 transition hover:bg-slate-50 dark:hover:bg-white/5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                      <HealthBadge health={s.health} reason={s.reason} />
                    </div>
                    <div className="mt-2"><ProgressBar pct={s.pct} color={p.color} /></div>
                    <p className="tnum mt-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{s.done}/{s.total} tâches · {s.pct} %</span>
                      {left !== null && <span>{left < 0 ? 'Rendu dépassé' : left === 0 ? 'Rendu aujourd’hui' : `Rendu dans ${left} j`}</span>}
                    </p>
                  </Link>
                )
              })}
              {projects.length === 0 && <Empty>Crée ton premier projet avec le « + » du menu.</Empty>}
            </div>
          </Section>

          <Section title="Derniers messages" action={<Link to="/chat" className={moreLink}>Ouvrir le chat</Link>}>
            {messages.length ? messages.map((m) => (
              <Link key={m.id} to={`/chat/${m.channel_id}`} className="flex items-start gap-2.5 rounded-xl px-3 py-2 transition hover:bg-slate-50 dark:hover:bg-white/5">
                <Avatar profile={people.get(m.author_id)} size={26} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-slate-500 dark:text-slate-400"><b className="font-semibold text-slate-700 dark:text-slate-200">{people.get(m.author_id)?.first_name ?? 'Quelqu’un'}</b> · #{channels.find((c) => c.id === m.channel_id)?.name ?? 'canal'} · {timeAgo(m.created_at)}</span>
                  <span className="block truncate text-sm">{m.body || '📎 pièce jointe'}</span>
                </span>
              </Link>
            )) : <Empty>Aucun message pour l'instant.</Empty>}
          </Section>

          <Section title="Fichiers récents" action={<Link to="/fichiers" className={moreLink}>Tous les fichiers</Link>}>
            {files.length ? files.slice(0, 4).map((f) => (
              <div key={f.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1"><FileLink file={f} /></span>
                <span className="shrink-0 text-xs text-slate-500">{people.get(f.uploaded_by ?? '')?.first_name ?? ''} · {timeAgo(f.created_at)}</span>
              </div>
            )) : <Empty>Aucun fichier déposé.</Empty>}
          </Section>
        </div>
      </div>
      {open && <Suspense fallback={null}><TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} /></Suspense>}
    </div>
  )
}
