import { useMemo, useState } from 'react'
import type { Profile, Status, Task } from '../../lib/types'
import { PRIORITY_RANK, STATUSES, STATUS_LABELS } from '../../lib/labels'
import { formatDateTime, isOverdue } from '../../lib/dates'
import { inputCls } from '../../lib/ui'
import { PriorityBadge } from './TaskCard'

type SortKey = 'title' | 'due_at' | 'priority' | 'status'

export default function TaskListView({ tasks, people, onOpen }: {
  tasks: Task[]
  people: Map<string, Profile>
  onOpen: (id: string) => void
}) {
  const [sort, setSort] = useState<SortKey>('due_at')
  const [asc, setAsc] = useState(true)
  const [status, setStatus] = useState<Status | ''>('')
  const [assignee, setAssignee] = useState('')

  const rows = useMemo(() => {
    const filtered = tasks.filter((t) =>
      (!status || t.status === status) && (!assignee || t.task_assignees.some((a) => a.user_id === assignee)))
    const val = (t: Task) =>
      sort === 'title' ? t.title.toLowerCase()
      : sort === 'priority' ? PRIORITY_RANK[t.priority]
      : sort === 'status' ? STATUSES.indexOf(t.status)
      : t.due_at ? new Date(t.due_at).getTime() : Infinity
    return [...filtered].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (asc ? 1 : -1))
  }, [tasks, sort, asc, status, assignee])

  const head = (key: SortKey, label: string) => (
    <th className="cursor-pointer px-3 py-2 text-left font-medium"
      onClick={() => { if (sort === key) setAsc(!asc); else { setSort(key); setAsc(true) } }}>
      {label} {sort === key ? (asc ? '↑' : '↓') : ''}
    </th>
  )

  return (
    <div>
      <div className="mb-3 flex gap-3">
        <select className={inputCls + ' max-w-48'} value={status} onChange={(e) => setStatus(e.target.value as Status | '')} aria-label="Filtrer par statut">
          <option value="">Tous les statuts</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select className={inputCls + ' max-w-48'} value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Filtrer par responsable">
          <option value="">Tous les responsables</option>
          {[...people.values()].map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm dark:bg-slate-800">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
            <tr>{head('title', 'Tâche')}{head('status', 'Statut')}{head('priority', 'Priorité')}{head('due_at', 'Échéance')}
              <th className="px-3 py-2 text-left font-medium">Responsables</th></tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} onClick={() => onOpen(t.id)} data-overdue={isOverdue(t)}
                className={'cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40 ' +
                  (isOverdue(t) ? 'text-red-600 dark:text-red-400' : '')}>
                <td className="px-3 py-2 font-medium">{t.title}</td>
                <td className="px-3 py-2">{STATUS_LABELS[t.status]}</td>
                <td className="px-3 py-2"><PriorityBadge priority={t.priority} /></td>
                <td className="px-3 py-2">{isOverdue(t) && '⚠ '}{formatDateTime(t.due_at)}</td>
                <td className="px-3 py-2">{t.task_assignees.map((a) => people.get(a.user_id)?.first_name).filter(Boolean).join(', ') || '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">Aucune tâche.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
