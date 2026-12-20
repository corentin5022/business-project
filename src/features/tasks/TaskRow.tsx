import { Check, Circle, CircleCheck, Lock } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Dependency, Profile, Project, Task } from '../../lib/types'
import { isOverdue } from '../../lib/dates'
import { unfinishedPrerequisites } from '../../lib/taskRules'
import { AvatarStack, DueChip, PriorityFlag } from '../../components/ui'

// Une ligne de tâche, réutilisée sur l'accueil et « Mes tâches ».
// Le rond à gauche termine la tâche d'un clic (sauf si elle est bloquée par un prérequis).
export default function TaskRow({ task, project, people, deps, allTasks, onOpen, showProject = true }: {
  task: Task
  project?: Project
  people: Map<string, Profile>
  deps: Dependency[]
  allTasks: Task[]
  onOpen: () => void
  showProject?: boolean
}) {
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const done = task.status === 'done'
  const blockers = unfinishedPrerequisites(task.id, deps, allTasks)
  const blocked = !done && blockers.length > 0

  async function toggle(e: React.MouseEvent) {
    e.stopPropagation()
    if (blocked || busy) return
    setBusy(true)
    await supabase.from('tasks').update({ status: done ? 'todo' : 'done' }).eq('id', task.id)
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    setBusy(false)
  }

  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }} data-overdue={isOverdue(task)}
      className="group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-slate-50 dark:hover:bg-white/5">
      <button onClick={toggle} disabled={blocked} aria-label={done ? 'Remettre à faire' : blocked ? `Bloquée par « ${blockers[0].title} »` : 'Marquer comme faite'}
        title={blocked ? `Bloquée : termine d'abord « ${blockers[0].title} »` : done ? 'Remettre à faire' : 'Marquer comme faite'}
        className={'relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ' + (done ? 'text-emerald-500' : blocked ? 'text-slate-300 dark:text-slate-600' : 'text-slate-300 hover:text-emerald-500 dark:text-slate-500')}>
        {done ? <CircleCheck size={20} /> : blocked ? <Lock size={15} /> : <><Circle size={20} strokeWidth={1.8} /><Check size={12} strokeWidth={3} className="absolute opacity-0 transition group-hover:opacity-100" /></>}
      </button>
      <div className="min-w-0 flex-1">
        <p className={'truncate text-sm font-medium ' + (done ? 'text-slate-400 line-through' : '')}>{task.title}</p>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {showProject && project && (
            <span className="flex min-w-0 items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: project.color }} /><span className="truncate">{project.name}</span></span>
          )}
          <DueChip task={task} className="shrink-0 sm:hidden" />
        </div>
      </div>
      <div className="hidden sm:block"><AvatarStack ids={task.task_assignees.map((a) => a.user_id)} people={people} size={22} /></div>
      {!done && <PriorityFlag priority={task.priority} />}
      <span className="hidden shrink-0 sm:block"><DueChip task={task} /></span>
    </div>
  )
}
