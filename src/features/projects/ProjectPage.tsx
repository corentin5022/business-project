import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Profile, Status, Task } from '../../lib/types'
import { formatDate, formatDateTime, isOverdue } from '../../lib/dates'
import { frenchError } from '../../lib/errors'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import { useDependencies, useProjectMembers, useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import Avatar from '../../components/layout/Avatar'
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

type Tab = 'overview' | 'kanban' | 'list' | 'calendar' | 'gantt' | 'files' | 'notes' | 'canva'

export default function ProjectPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { projectId } = useParams()
  const qc = useQueryClient()
  const { data: projects, isLoading } = useProjects(info.workspace.id)
  const project = projects?.find((p) => p.id === projectId)
  const { data: tasks = [] } = useTasks(projectId)
  const { data: deps = [] } = useDependencies()
  const { data: members } = useMembers(info.workspace.id)
  const { data: involved = [] } = useProjectMembers(projectId ?? '')
  const { data: allNotes = [] } = useNotes(info.workspace.id)
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>(params.get('onglet') === 'fichiers' ? 'files' : params.get('onglet') === 'notes' ? 'notes' : params.get('onglet') === 'canva' ? 'canva' : 'overview')
  const [localDialog, setDialog] = useState<{ taskId: string | null } | null>(null)
  const linked = params.get('tache')
  const dialog = localDialog ?? (linked ? { taskId: linked } : null)
  const closeDialog = () => { setDialog(null); if (linked) setParams({}, { replace: true }) }
  const [editing, setEditing] = useState(false)

  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])

  if (isLoading) return <p>Chargement…</p>
  if (!project) return <p>Projet introuvable.</p>

  async function move(task: Task, status: Status): Promise<string | null> {
    const { error } = await supabase.from('tasks').update({ status }).eq('id', task.id)
    if (error) return frenchError(error.message)
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    return null
  }

  const tabBtn = (t: Tab, label: string) => (
    <button onClick={() => setTab(t)} aria-pressed={tab === t}
      className={'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ' + (tab === t ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-700')}>{label}</button>
  )

  const upcoming = tasks.filter((t) => t.due_at && t.status !== 'done').slice(0, 6)
  const overdue = tasks.filter(isOverdue)
  const done = tasks.filter((t) => t.status === 'done').length

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="h-4 w-4 rounded-full" style={{ background: project.color }} />
        <h1 className="text-2xl font-semibold">{project.name}</h1>
        <span className="text-sm text-slate-500">{formatDate(project.start_date)} → {formatDate(project.end_date)}</span>
        <div className="ml-auto flex gap-2">
          <button className={ghostBtn} onClick={() => setEditing(true)}>Modifier</button>
          <button className={primaryBtn} onClick={() => setDialog({ taskId: null })}>+ Tâche</button>
        </div>
      </div>
      <div className="mt-4 flex gap-1 overflow-x-auto pb-1">{tabBtn('overview', "Vue d'ensemble")}{tabBtn('kanban', 'Kanban')}{tabBtn('list', 'Liste')}{tabBtn('calendar', 'Calendrier')}{tabBtn('gantt', 'Gantt')}{tabBtn('files', 'Fichiers')}{tabBtn('notes', 'Notes')}{tabBtn('canva', 'Canva')}</div>

      <div className="mt-5">
        {tab === 'overview' && (
          <div className="grid max-w-4xl gap-4 md:grid-cols-2">
            <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800 md:col-span-2">
              <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300">{project.description || 'Pas de description.'}</p>
              <p className="mt-3 text-sm">Avancement : <b>{done}/{tasks.length}</b> tâches faites
                {overdue.length > 0 && <span className="ml-3 font-semibold text-red-600 dark:text-red-400">⚠ {overdue.length} en retard</span>}</p>
              {project.end_date && <p className="mt-1 text-sm">Rendu final : <b>{formatDate(project.end_date)}</b></p>}
            </section>
            <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
              <h2 className="mb-2 font-medium">Prochaines deadlines</h2>
              {upcoming.length === 0 && <p className="text-sm text-slate-400">Aucune deadline.</p>}
              <ul className="flex flex-col gap-1 text-sm">
                {upcoming.map((t) => (
                  <li key={t.id}><button className={'text-left hover:underline ' + (isOverdue(t) ? 'text-red-600 dark:text-red-400' : '')}
                    onClick={() => setDialog({ taskId: t.id })}>{isOverdue(t) && '⚠ '}{t.title} · {formatDateTime(t.due_at)}</button></li>
                ))}
              </ul>
            </section>
            <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
              <h2 className="mb-2 font-medium">Membres impliqués</h2>
              {involved.length === 0 && <p className="text-sm text-slate-400">Personne pour l'instant.</p>}
              <ul className="flex flex-col gap-2 text-sm">
                {involved.map((p) => <li key={p.id} className="flex items-center gap-2"><Avatar profile={p} size={24} />{p.first_name} {p.last_name}</li>)}
              </ul>
            </section>
          </div>
        )}
        {tab === 'kanban' && <KanbanBoard tasks={tasks} allTasks={tasks} deps={deps} people={people} onOpen={(id) => setDialog({ taskId: id })} onMove={move} />}
        {tab === 'calendar' && <CalendarView tasks={tasks} projects={projects ?? []} onOpen={(t) => setDialog({ taskId: t.id })} />}
        {tab === 'gantt' && <GanttPanel projects={[project]} tasks={tasks} deps={deps} people={people} onOpenTask={(t) => setDialog({ taskId: t.id })} />}
        {tab === 'canva' && (
          <div className="max-w-4xl rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
            <CanvaPanel workspaceId={info.workspace.id} projectId={project.id} tasks={tasks} isAdmin={info.role === 'admin'} />
          </div>
        )}
        {tab === 'notes' && (
          <div className="max-w-3xl rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
            <NotesList workspaceId={info.workspace.id} projectId={project.id} notes={allNotes.filter((n) => n.project_id === project.id)} people={people} />
          </div>
        )}
        {tab === 'files' && (
          <div className="max-w-3xl rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
            <FilesPanel workspaceId={info.workspace.id} projectId={project.id} people={people} isAdmin={info.role === 'admin'} />
          </div>
        )}
        {tab === 'list' && <TaskListView tasks={tasks} people={people} onOpen={(id) => setDialog({ taskId: id })} />}
      </div>

      {dialog && <TaskDialog taskId={dialog.taskId} projectId={project.id} people={people} onClose={closeDialog} />}
      {editing && <ProjectFormModal workspaceId={info.workspace.id} project={project} onClose={() => setEditing(false)} />}
    </div>
  )
}
