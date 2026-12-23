import { Check, Circle, CircleCheck, Lock } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { tryWrite } from '../../lib/write'
import type { Dependency, Profile, Project, Task } from '../../lib/types'
import { isOverdue } from '../../lib/dates'
import { unfinishedPrerequisites } from '../../lib/taskRules'
import { AvatarStack, DueChip, PriorityFlag } from '../../components/ui'
import { useAuth } from '../auth/AuthProvider'
import { NewTag } from '../../components/Fresh'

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
  const { session } = useAuth()
  const uid = session?.user.id
  const [busy, setBusy] = useState(false)
  // Si je suis assigné(e), le rond coche MA part (la tâche se termine quand tout le monde a fini) ; sinon il termine la tâche.
  const mine = task.task_assignees.find((a) => a.user_id === uid)
  const shared = task.task_assignees.length
  const partsDone = task.task_assignees.filter((a) => a.done_at).length
  const taskDone = task.status === 'done'
  const done = mine ? !!mine.done_at || taskDone : taskDone
  const blockers = unfinishedPrerequisites(task.id, deps, allTasks)
  const blocked = !done && blockers.length > 0

  async function toggle(e: React.MouseEvent) {
    e.stopPropagation()
    if (blocked || busy) return
    setBusy(true)
    await tryWrite(mine
      ? supabase.from('task_assignees').update({ done_at: mine.done_at ? null : new Date().toISOString() }).match({ task_id: task.id, user_id: uid })
      : supabase.from('tasks').update({ status: done ? 'todo' : 'done' }).eq('id', task.id))
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    setBusy(false)
  }

  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen() }} data-overdue={isOverdue(task)}
      className="group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-slate-50 dark:hover:bg-white/5">
      <button onClick={toggle} disabled={blocked} aria-label={done ? (mine ? 'Décocher ma part' : 'Remettre à faire') : blocked ? `Bloquée par « ${blockers[0].title} »` : (mine ? 'Cocher ma part' : 'Marquer comme faite')}
        title={blocked ? `Bloquée : termine d'abord « ${blockers[0].title} »` : done ? (mine ? 'Décocher ma part' : 'Remettre à faire') : (mine && shared > 1 ? 'Cocher ma part de la tâche' : 'Marquer comme faite')}
        className={'relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ' + (done ? 'text-emerald-500' : blocked ? 'text-slate-300 dark:text-slate-600' : 'text-slate-300 hover:text-emerald-500 dark:text-slate-500')}>
        {done ? <CircleCheck size={20} /> : blocked ? <Lock size={15} /> : <><Circle size={20} strokeWidth={1.8} /><Check size={12} strokeWidth={3} className="absolute opacity-0 transition group-hover:opacity-100" /></>}
      </button>
      <div className="min-w-0 flex-1">
        <p className={'truncate text-sm font-medium ' + (taskDone ? 'text-slate-400 line-through' : '')}>{task.title}{mine && <NewTag section="taches" at={mine.created_at} by={mine.assigned_by} />}{task.blocked_reason && !taskDone && <span title={task.blocked_reason} className="ml-2 rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-500/20 dark:text-red-300">🚧 Bloquée</span>}{task.repeat_every && !taskDone && <span title="Tâche répétée" className="ml-2 text-xs text-slate-400">🔁</span>}{shared > 1 && <span className="tnum ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300" title="Personnes qui ont fini leur part">{partsDone}/{shared}</span>}</p>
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
