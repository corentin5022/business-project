import type { Profile, Task } from '../../lib/types'
import { PRIORITY_LABELS } from '../../lib/labels'
import { formatDateTime, isOverdue } from '../../lib/dates'
import Avatar from '../../components/layout/Avatar'

const prioColor: Record<string, string> = {
  low: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  medium: 'bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200',
  high: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200',
  urgent: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200',
}

export function PriorityBadge({ priority }: { priority: Task['priority'] }) {
  return <span className={'rounded-full px-2 py-0.5 text-xs ' + prioColor[priority]}>{PRIORITY_LABELS[priority]}</span>
}

export default function TaskCard({ task, people, blocked, onOpen }: {
  task: Task
  people: Map<string, Profile>
  blocked: boolean
  onOpen: () => void
}) {
  const overdue = isOverdue(task)
  const done = task.subtasks.filter((s) => s.done).length
  return (
    <div draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)} onClick={onOpen}
      data-overdue={overdue}
      className={'cursor-pointer rounded-xl border bg-white p-3 text-sm shadow-sm hover:shadow dark:bg-slate-800 ' +
        (overdue ? 'border-red-400 dark:border-red-500' : 'border-slate-200 dark:border-slate-700')}>
      <p className="font-medium">{task.title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <PriorityBadge priority={task.priority} />
        {blocked && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs dark:bg-slate-600">🔒 Bloquée</span>}
        {task.subtasks.length > 0 && <span className="text-xs text-slate-500">☑ {done}/{task.subtasks.length}</span>}
      </div>
      {task.due_at && (
        <p className={'mt-2 text-xs ' + (overdue ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400')}>
          {overdue ? '⚠ En retard · ' : '⏰ '}{formatDateTime(task.due_at)}
        </p>
      )}
      <div className="mt-2 flex -space-x-2">
        {task.task_assignees.map((a) => <Avatar key={a.user_id} profile={people.get(a.user_id)} size={24} />)}
      </div>
    </div>
  )
}
