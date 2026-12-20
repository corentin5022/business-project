import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { Profile, Status, Task } from '../../lib/types'
import { PRIORITY_RANK, STATUSES, STATUS_LABELS } from '../../lib/labels'
import { isOverdue } from '../../lib/dates'
import { inputCls } from '../../lib/ui'
import { AvatarStack, DueChip, PriorityFlag, StatusPill } from '../../components/ui'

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
    <th className="cursor-pointer select-none px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide"
      onClick={() => { if (sort === key) setAsc(!asc); else { setSort(key); setAsc(true) } }}>
      <span className="inline-flex items-center gap-1">{label}{sort === key && (asc ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</span>
    </th>
  )

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <select className={inputCls + ' max-w-48'} value={status} onChange={(e) => setStatus(e.target.value as Status | '')} aria-label="Filtrer par statut">
          <option value="">Tous les statuts</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select className={inputCls + ' max-w-48'} value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Filtrer par responsable">
          <option value="">Tous les responsables</option>
          {[...people.values()].map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-slate-500 dark:border-white/10">
            <tr>{head('title', 'Tâche')}{head('status', 'Statut')}{head('priority', 'Priorité')}{head('due_at', 'Échéance')}
              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">Responsables</th></tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} onClick={() => onOpen(t.id)} data-overdue={isOverdue(t)}
                className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-white/5 dark:hover:bg-white/5">
                <td className={'px-4 py-2.5 font-medium ' + (t.status === 'done' ? 'text-slate-400 line-through' : '')}>{t.title}</td>
                <td className="px-4 py-2.5"><StatusPill status={t.status} /></td>
                <td className="px-4 py-2.5"><PriorityFlag priority={t.priority} label /></td>
                <td className="px-4 py-2.5"><DueChip task={t} /></td>
                <td className="px-4 py-2.5"><AvatarStack ids={t.task_assignees.map((a) => a.user_id)} people={people} size={24} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Aucune tâche.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
