import { useMemo, useState } from 'react'
import type { Profile, Task } from '../../lib/types'
import { formatDateTime, isOverdue } from '../../lib/dates'
import { useTasks, useProjects } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useAuth } from '../auth/AuthProvider'
import TaskDialog from './TaskDialog'
import { PriorityBadge } from './TaskCard'

export default function MyTasksPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { session } = useAuth()
  const uid = session!.user.id
  const { data: tasks = [] } = useTasks()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: members } = useMembers(info.workspace.id)
  const [open, setOpen] = useState<Task | null>(null)
  const [showDone, setShowDone] = useState(false)

  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const mine = tasks.filter((t) => t.task_assignees.some((a) => a.user_id === uid) && (showDone || t.status !== 'done'))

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
      <div className="flex items-center">
        <h1 className="text-2xl font-semibold">Mes tâches</h1>
        <label className="ml-auto text-sm"><input type="checkbox" className="mr-2" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Afficher les tâches faites</label>
      </div>
      {mine.length === 0 && <p className="mt-6 text-slate-500">Aucune tâche ne t'est assignée. 🎉</p>}
      {groups.map(([label, list]) => list.length > 0 && (
        <section key={label} className="mt-6">
          <h2 className={'mb-2 font-medium ' + (label === 'En retard' ? 'text-red-600 dark:text-red-400' : '')}>{label} ({list.length})</h2>
          <ul className="flex flex-col gap-2">
            {list.map((t) => {
              const p = projects.find((x) => x.id === t.project_id)
              return (
                <li key={t.id}>
                  <button onClick={() => setOpen(t)} data-overdue={isOverdue(t)}
                    className={'flex w-full items-center gap-3 rounded-xl border bg-white p-3 text-left shadow-sm hover:shadow dark:bg-slate-800 ' +
                      (isOverdue(t) ? 'border-red-400 dark:border-red-500' : 'border-slate-200 dark:border-slate-700')}>
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p?.color }} />
                    <span className="flex-1"><span className="font-medium">{t.title}</span>
                      <span className="ml-2 text-xs text-slate-500">{p?.name}</span></span>
                    <PriorityBadge priority={t.priority} />
                    <span className={'text-xs ' + (isOverdue(t) ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500')}>{formatDateTime(t.due_at)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
