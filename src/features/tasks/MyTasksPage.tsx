import { useMemo, useState } from 'react'
import type { Profile, Task } from '../../lib/types'
import { isOverdue } from '../../lib/dates'
import { useDependencies, useTasks, useProjects } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useAuth } from '../auth/AuthProvider'
import TaskDialog from './TaskDialog'
import TaskRow from './TaskRow'
import QuickTaskBar from './QuickTaskBar'
import { PageHeader } from '../../components/ui'
import { primaryBtn } from '../../lib/ui'

export default function MyTasksPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { session } = useAuth()
  const uid = session!.user.id
  const { data: tasks = [] } = useTasks()
  const { data: deps = [] } = useDependencies()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: members } = useMembers(info.workspace.id)
  const [open, setOpen] = useState<Task | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [adding, setAdding] = useState(false) // téléphone : la barre de création est repliée

  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const list = useMemo(() => [...people.values()].map((p) => ({ id: p.id, name: p.first_name })), [people])
  const mine = tasks.filter((t) => t.task_assignees.some((a) => a.user_id === uid) && (showDone || t.status !== 'done'))
    .sort((a, b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity))

  const now = Date.now()
  const week = now + 7 * 864e5
  const groups: [string, Task[]][] = [
    ['En retard', mine.filter(isOverdue)],
    ['Cette semaine', mine.filter((t) => !isOverdue(t) && t.due_at && new Date(t.due_at).getTime() <= week)],
    ['Plus tard', mine.filter((t) => t.due_at && new Date(t.due_at).getTime() > week)],
    ['Sans deadline', mine.filter((t) => !t.due_at)],
  ]

  return (
    <div className="max-w-3xl">
      <PageHeader title="Mes tâches" subtitle="Tout ce qui t'est assigné, du plus urgent au plus lointain."
        actions={<label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Afficher les tâches faites</label>} />
      {projects.length > 0 && (
        <button type="button" className={primaryBtn + ' mb-4 w-full md:hidden'} aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
          {adding ? 'Masquer' : '+ Nouvelle tâche'}
        </button>
      )}
      <div className={adding ? '' : 'hidden md:block'}><QuickTaskBar projects={projects} people={list} uid={uid} /></div>
      {mine.length === 0 && <p className="card p-8 text-center text-slate-500">Aucune tâche ne t'est assignée. 🎉</p>}
      {groups.map(([label, list]) => list.length > 0 && (
        <section key={label} className="mb-5">
          <h2 className={'mb-1.5 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wide ' + (label === 'En retard' ? 'text-red-600 dark:text-red-400' : 'text-slate-500')}>
            {label}<span className="tnum rounded-full bg-slate-100 px-2 py-px text-[11px] font-medium normal-case tracking-normal text-slate-500 dark:bg-slate-700 dark:text-slate-300">{list.length}</span>
          </h2>
          <div className="card p-1.5">
            {list.map((t) => <TaskRow key={t.id} task={t} project={projects.find((x) => x.id === t.project_id)} people={people} deps={deps} allTasks={tasks} onOpen={() => setOpen(t)} />)}
          </div>
        </section>
      ))}
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
