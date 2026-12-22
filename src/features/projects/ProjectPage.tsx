import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Profile, Status, Task } from '../../lib/types'
import { formatDate, isOverdue } from '../../lib/dates'
import { frenchError } from '../../lib/errors'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import { useDependencies, useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import Avatar from '../../components/layout/Avatar'
import DuplicateModal from './DuplicateModal'
import ProjectActionsModal, { setArchived } from './ProjectActionsModal'
import { Archive, CalendarDays, CalendarRange, ChartGantt, Columns3, FileText, FolderOpen, LayoutDashboard, List, Palette, Pencil, Plus, Copy, BookCheck, UserPlus } from 'lucide-react'
import { Empty, HealthBadge, ProgressBar, Section, Stat, StackedStatusBar, STATUS_STYLE } from '../../components/ui'
import { projectStats } from '../../lib/health'
import { STATUSES, STATUS_LABELS } from '../../lib/labels'
import TaskRow from '../tasks/TaskRow'
import KanbanBoard from '../tasks/KanbanBoard'
import TaskListView from '../tasks/TaskListView'
import TaskDialog from '../tasks/TaskDialog'
import CalendarView from '../tasks/CalendarView'
import GanttPanel from '../gantt/GanttPanel'
import ProjectFormModal from './ProjectFormModal'
import FilesPanel from '../files/FilesPanel'
import NotesList from '../notes/NotesList'
import CanvaPanel from '../canva/CanvaPanel'
import { useNotes } from '../../hooks/useNotes'
import DossierPage from '../dossier/DossierPage'
import { bpProject } from '../../lib/nav'
import AssignBoard from '../tasks/AssignBoard'

type Tab = 'overview' | 'kanban' | 'list' | 'calendar' | 'gantt' | 'files' | 'notes' | 'canva' | 'dossier' | 'assign'

export default function ProjectPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { projectId } = useParams()
  const qc = useQueryClient()
  const { data: projects, isLoading } = useProjects(info.workspace.id, { all: true })
  const project = projects?.find((p) => p.id === projectId)
  const { data: tasks = [] } = useTasks(projectId)
  const { data: deps = [] } = useDependencies()
  const { data: members } = useMembers(info.workspace.id)
  const { data: allNotes = [] } = useNotes(info.workspace.id)
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>(params.get('onglet') === 'fichiers' ? 'files' : params.get('onglet') === 'notes' ? 'notes' : params.get('onglet') === 'canva' ? 'canva' : params.get('onglet') === 'dossier' ? 'dossier' : params.get('onglet') === 'repartir' ? 'assign' : 'overview')
  // après l'ajout des tâches du modèle, on passe à la répartition (la page est déjà ouverte)
  const asked = params.get('onglet')
  useEffect(() => { if (asked === 'repartir') setTab('assign') }, [asked])
  const [localDialog, setDialog] = useState<{ taskId: string | null } | null>(null)
  const linked = params.get('tache')
  const dialog = localDialog ?? (linked ? { taskId: linked } : null)
  const closeDialog = () => { setDialog(null); if (linked) setParams({}, { replace: true }) }
  const [editing, setEditing] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [managing, setManaging] = useState(false)

  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])

  if (isLoading) return <p>Chargement…</p>
  if (!project) return <p>Projet introuvable.</p>

  async function move(task: Task, status: Status): Promise<string | null> {
    const { error } = await supabase.from('tasks').update({ status }).eq('id', task.id)
    if (error) return frenchError(error.message)
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    return null
  }

  const tabBtn = (id: Tab, label: string, Icon: typeof LayoutDashboard) => (
    <button onClick={() => setTab(id)} aria-pressed={tab === id}
      className={'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full ' +
        (tab === id ? 'text-indigo-700 after:bg-indigo-600 dark:text-indigo-200 dark:after:bg-indigo-400' : 'text-slate-500 after:bg-transparent hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100')}>
      <Icon size={16} />{label}
    </button>
  )

  const stats = projectStats(project, tasks)
  const upcoming = tasks.filter((t) => t.due_at && t.status !== 'done').sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime()).slice(0, 6)
  const load = [...people.values()].map((p) => {
    const mine = tasks.filter((t) => t.status !== 'done' && t.task_assignees.some((a) => a.user_id === p.id))
    return { p, open: mine.length, late: mine.filter(isOverdue).length }
  }).filter((x) => x.open > 0).sort((a, b) => b.open - a.open)
  const maxLoad = Math.max(1, ...load.map((x) => x.open))
  const unassigned = tasks.filter((t) => t.status !== 'done' && t.task_assignees.length === 0).length
  const rendu = stats.daysLeft === null ? null : stats.daysLeft < 0 ? 'Rendu dépassé' : stats.daysLeft === 0 ? "Rendu aujourd'hui" : `Rendu dans ${stats.daysLeft} j`

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span className="mt-1 hidden h-11 w-11 shrink-0 sm:flex items-center justify-center rounded-xl text-lg font-bold text-white shadow-sm" style={{ background: project.color }}>{project.name.replace(/^\[[^\]]*\]\s*/, '').charAt(0).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-bold leading-tight md:text-[1.75rem]">{project.name}</h1>
            <HealthBadge health={stats.health} reason={stats.reason} />
          </div>
          <p className="tnum mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1"><CalendarRange size={14} />{formatDate(project.start_date)} → {formatDate(project.end_date)}</span>
            {rendu && <span className={'font-medium ' + (stats.daysLeft! < 0 ? 'text-red-600 dark:text-red-400' : '')}>{rendu}</span>}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <button className={ghostBtn} onClick={() => setDuplicating(true)} title="Copier la structure de ce projet (tâches et sous-tâches, sans dates ni responsables)"><Copy size={15} />Dupliquer</button>
          <button className={ghostBtn} onClick={() => setEditing(true)}><Pencil size={15} />Modifier</button>
          <button className={ghostBtn} onClick={() => setManaging(true)} title="Archiver ou supprimer ce projet" aria-label="Archiver ou supprimer ce projet"><Archive size={15} /></button>
          <button className={primaryBtn} onClick={() => setDialog({ taskId: null })}><Plus size={16} />Tâche</button>
        </div>
      </div>
      {project.archived_at && (
        <p role="status" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          <span className="flex-1">📦 Ce projet est archivé : il n’apparaît plus dans les listes et ses rappels sont coupés.</span>
          <button className={ghostBtn} onClick={async () => { if (await setArchived(project.id, false)) await qc.invalidateQueries() }}>Désarchiver</button>
        </p>
      )}
      <div className="-mx-4 mt-5 flex overflow-x-auto border-b border-slate-200 px-4 md:mx-0 md:px-0 dark:border-white/10">
        {tabBtn('overview', "Vue d'ensemble", LayoutDashboard)}{bpProject(projects ?? [])?.id === project.id && tabBtn('dossier', 'Dossier BP', BookCheck)}{tabBtn('kanban', 'Kanban', Columns3)}{tabBtn('list', 'Liste', List)}{tabBtn('assign', 'Répartir', UserPlus)}{tabBtn('calendar', 'Calendrier', CalendarDays)}{tabBtn('gantt', 'Gantt', ChartGantt)}{tabBtn('files', 'Fichiers', FolderOpen)}{tabBtn('notes', 'Notes', FileText)}{tabBtn('canva', 'Canva', Palette)}
      </div>

      <div className="mt-6">
        {tab === 'overview' && (
          <div className="flex flex-col gap-5">
            {project.description && <p className="max-w-3xl whitespace-pre-wrap text-slate-600 dark:text-slate-300">{project.description}</p>}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Avancement" value={<>{stats.pct}<span className="text-lg font-semibold text-slate-400"> %</span></>} tone="brand" hint={`${stats.done} / ${stats.total} tâches faites`} />
              <Stat label="En cours" value={stats.byStatus.in_progress + stats.byStatus.in_review} hint={`${stats.byStatus.todo} à faire`} />
              <Stat label="En retard" value={stats.overdue} tone={stats.overdue ? 'red' : 'green'} hint={stats.overdue ? 'à rattraper en priorité' : 'tout est dans les temps'} />
              <Stat label="Échéances sous 3 j" value={stats.dueSoon} tone={stats.dueSoon ? 'amber' : undefined} hint={unassigned ? `${unassigned} tâche(s) sans responsable` : 'toutes assignées'} />
            </div>
            {unassigned > 0 && (
              <button type="button" className={ghostBtn + ' self-start'} onClick={() => setTab('assign')}><UserPlus size={15} />Répartir les {unassigned} tâche(s) sans responsable</button>
            )}
            <div className="grid gap-5 lg:grid-cols-5">
              <section className="card min-w-0 p-5 lg:col-span-3">
                <h2 className="text-sm font-semibold">Où en est le projet ?</h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{stats.reason}.</p>
                <div className="mt-4"><StackedStatusBar byStatus={stats.byStatus} total={stats.total} /></div>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {STATUSES.map((s) => (
                    <li key={s} className="flex items-center gap-1.5"><span className={'h-2 w-2 rounded-full ' + STATUS_STYLE[s].dot} />{STATUS_LABELS[s]}<b className="tnum">{stats.byStatus[s]}</b></li>
                  ))}
                </ul>
                {stats.elapsed !== null && (
                  <div className="mt-6 grid gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <div><div className="mb-1 flex justify-between"><span>Temps écoulé</span><b className="tnum text-slate-700 dark:text-slate-200">{Math.round(stats.elapsed * 100)} %</b></div><ProgressBar pct={Math.round(stats.elapsed * 100)} color="var(--color-slate-400)" /></div>
                    <div><div className="mb-1 flex justify-between"><span>Travail terminé</span><b className="tnum text-slate-700 dark:text-slate-200">{stats.pct} %</b></div><ProgressBar pct={stats.pct} color={project.color} /></div>
                    <p>Si le travail terminé est très en dessous du temps écoulé, le projet passe « à risque ».</p>
                  </div>
                )}
              </section>
              <section className="card min-w-0 p-5 lg:col-span-2">
                <h2 className="text-sm font-semibold">Charge de travail</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Tâches ouvertes par personne : pour équilibrer l'équipe.</p>
                <ul className="mt-4 flex flex-col gap-3">
                  {load.map(({ p, open, late }) => (
                    <li key={p.id} className="flex items-center gap-3 text-sm">
                      <Avatar profile={p} size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between"><span className="truncate font-medium">{p.first_name}</span>
                          <span className="tnum text-xs text-slate-500">{open} ouverte{open > 1 ? 's' : ''}{late > 0 && <b className="ml-1.5 text-red-600 dark:text-red-400">· {late} en retard</b>}</span></div>
                        <div className="mt-1"><ProgressBar pct={Math.round((open / maxLoad) * 100)} color={late ? '#ef4444' : project.color} h={5} /></div>
                      </div>
                    </li>
                  ))}
                  {load.length === 0 && <li className="text-sm text-slate-400">Personne n'a de tâche ouverte{unassigned ? ' (certaines n’ont pas de responsable).' : '.'}</li>}
                </ul>
              </section>
            </div>
            <Section title="Prochaines échéances" count={upcoming.length}>
              {upcoming.length ? upcoming.map((t) => <TaskRow key={t.id} task={t} people={people} deps={deps} allTasks={tasks} showProject={false} onOpen={() => setDialog({ taskId: t.id })} />) : <Empty>Aucune échéance à venir.</Empty>}
            </Section>
          </div>
        )}
        {tab === 'dossier' && <DossierPage info={info} embedded />}
        {tab === 'assign' && <AssignBoard tasks={tasks} people={people} onOpen={(id) => setDialog({ taskId: id })} />}
        {tab === 'kanban' && <KanbanBoard tasks={tasks} allTasks={tasks} deps={deps} people={people} onOpen={(id) => setDialog({ taskId: id })} onMove={move} />}
        {tab === 'calendar' && <CalendarView tasks={tasks} projects={projects ?? []} onOpen={(t) => setDialog({ taskId: t.id })} />}
        {tab === 'gantt' && <GanttPanel projects={[project]} tasks={tasks} deps={deps} people={people} onOpenTask={(t) => setDialog({ taskId: t.id })} />}
        {tab === 'canva' && (
          <div className="card max-w-4xl p-5">
            <CanvaPanel workspaceId={info.workspace.id} projectId={project.id} tasks={tasks} isAdmin={info.role === 'admin'} />
          </div>
        )}
        {tab === 'notes' && (
          <div className="card max-w-3xl p-5">
            <NotesList meeting workspaceId={info.workspace.id} projectId={project.id} notes={allNotes.filter((n) => n.project_id === project.id)} people={people} />
          </div>
        )}
        {tab === 'files' && (
          <div className="card max-w-3xl p-5">
            <FilesPanel workspaceId={info.workspace.id} projectId={project.id} people={people} isAdmin={info.role === 'admin'} />
          </div>
        )}
        {tab === 'list' && <TaskListView tasks={tasks} people={people} onOpen={(id) => setDialog({ taskId: id })} />}
      </div>

      {dialog && <TaskDialog taskId={dialog.taskId} projectId={project.id} people={people} onClose={closeDialog} />}
      {managing && <ProjectActionsModal project={project} isAdmin={info.role === 'admin'} onClose={() => setManaging(false)} />}
      {duplicating && <DuplicateModal project={project} onClose={() => setDuplicating(false)} />}
      {editing && <ProjectFormModal workspaceId={info.workspace.id} project={project} onClose={() => setEditing(false)} />}
    </div>
  )
}
