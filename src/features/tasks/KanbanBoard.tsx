import { useState } from 'react'
import type { Dependency, Profile, Status, Task } from '../../lib/types'
import { STATUSES, STATUS_LABELS } from '../../lib/labels'
import { blockedMessage, unfinishedPrerequisites } from '../../lib/taskRules'
import TaskCard from './TaskCard'

export default function KanbanBoard({ tasks, allTasks, deps, people, onOpen, onMove }: {
  tasks: Task[]
  allTasks: Task[]
  deps: Dependency[]
  people: Map<string, Profile>
  onOpen: (id: string) => void
  onMove: (task: Task, status: Status) => Promise<string | null>
}) {
  const [message, setMessage] = useState<string | null>(null)

  async function drop(e: React.DragEvent, status: Status) {
    e.preventDefault()
    const task = tasks.find((t) => t.id === e.dataTransfer.getData('text/plain'))
    if (!task || task.status === status) return
    const blockers = unfinishedPrerequisites(task.id, deps, allTasks)
    const msg = blockedMessage(status, blockers) ?? (await onMove(task, status))
    setMessage(msg)
  }

  return (
    <div>
      {message && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{message}</p>}
      <div className="grid gap-4 md:grid-cols-4">
        {STATUSES.map((status) => {
          const col = tasks.filter((t) => t.status === status)
          return (
            <div key={status} data-column={status} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, status)}
              className="min-h-40 rounded-2xl bg-slate-100 p-3 dark:bg-slate-800/60">
              <h3 className="mb-3 text-sm font-medium text-slate-600 dark:text-slate-300">
                {STATUS_LABELS[status]} <span className="text-slate-400">({col.length})</span>
              </h3>
              <div className="flex flex-col gap-2">
                {col.map((t) => (
                  <TaskCard key={t.id} task={t} people={people} onOpen={() => onOpen(t.id)}
                    blocked={unfinishedPrerequisites(t.id, deps, allTasks).length > 0} />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
