import { useState } from 'react'
import type { Dependency, Profile, Status, Task } from '../../lib/types'
import { STATUSES, STATUS_LABELS } from '../../lib/labels'
import { blockedMessage, unfinishedPrerequisites } from '../../lib/taskRules'
import { STATUS_STYLE } from '../../components/ui'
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
  const [over, setOver] = useState<Status | null>(null)

  async function drop(e: React.DragEvent, status: Status) {
    e.preventDefault()
    setOver(null)
    const task = tasks.find((t) => t.id === e.dataTransfer.getData('text/plain'))
    if (!task || task.status === status) return
    const blockers = unfinishedPrerequisites(task.id, deps, allTasks)
    const msg = blockedMessage(status, blockers) ?? (await onMove(task, status))
    setMessage(msg)
  }

  return (
    <div>
      {message && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/15 dark:text-red-300">{message}</p>}
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {STATUSES.map((status) => {
          const col = tasks.filter((t) => t.status === status)
          const st = STATUS_STYLE[status]
          const Icon = st.icon
          return (
            <div key={status} data-column={status} onDragOver={(e) => { e.preventDefault(); setOver(status) }} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e, status)}
              className={'min-h-48 w-[78vw] shrink-0 snap-start rounded-2xl p-2.5 transition md:w-auto ' +
                (over === status ? 'bg-indigo-50 ring-2 ring-indigo-300 dark:bg-indigo-500/10 dark:ring-indigo-400/40' : 'bg-slate-100/80 dark:bg-white/[.04]')}>
              <h3 className="mb-2.5 flex items-center gap-2 px-1.5 pt-1 text-sm font-semibold">
                <Icon size={16} strokeWidth={2.2} className={st.text} />
                {STATUS_LABELS[status]}
                <span className="tnum rounded-full bg-white px-2 text-xs font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300">{col.length}</span>
              </h3>
              <div className="flex flex-col gap-2">
                {col.map((t) => (
                  <TaskCard key={t.id} task={t} people={people} onOpen={() => onOpen(t.id)}
                    blocked={unfinishedPrerequisites(t.id, deps, allTasks).length > 0} />
                ))}
                {col.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400 dark:border-white/15">Glisse une tâche ici</p>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
