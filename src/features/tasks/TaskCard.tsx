import { Lock, ListChecks } from 'lucide-react'
import type { Profile, Task } from '../../lib/types'
import { isOverdue } from '../../lib/dates'
import { AvatarStack, DueChip, PriorityFlag } from '../../components/ui'

// Gardé pour les autres écrans qui affichaient l'ancien badge de priorité.
export function PriorityBadge({ priority }: { priority: Task['priority'] }) {
  return <PriorityFlag priority={priority} label />
}

const accent: Record<Task['priority'], string> = { low: '', medium: '', high: 'before:bg-amber-400', urgent: 'before:bg-red-500' }

export default function TaskCard({ task, people, blocked, onOpen }: {
  task: Task
  people: Map<string, Profile>
  blocked: boolean
  onOpen: () => void
}) {
  const overdue = isOverdue(task)
  const done = task.subtasks.filter((s) => s.done).length
  const total = task.subtasks.length
  return (
    <div draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)} onClick={onOpen}
      data-overdue={overdue}
      className={'card relative cursor-grab overflow-hidden p-3 text-sm transition hover:border-slate-300 hover:shadow-md active:cursor-grabbing dark:hover:border-white/20 ' +
        'before:absolute before:inset-y-0 before:left-0 before:w-1 ' + accent[task.priority]}>
      <p className={'font-medium leading-snug ' + (task.status === 'done' ? 'text-slate-400 line-through' : '')}>{task.title}</p>

      {total > 0 && (
        <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ListChecks size={14} />
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(done / total) * 100}%` }} /></div>
          <span className="tnum">{done}/{total}</span>
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <PriorityFlag priority={task.priority} />
        <DueChip task={task} />
        {blocked && <span title="Bloquée : un prérequis n'est pas terminé" className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300"><Lock size={12} />Bloquée</span>}
        <div className="ml-auto"><AvatarStack ids={task.task_assignees.map((a) => a.user_id)} people={people} size={22} /></div>
      </div>
    </div>
  )
}
