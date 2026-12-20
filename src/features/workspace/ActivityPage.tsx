import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, CheckCircle2, FileText, FolderKanban, ListPlus, MessageSquare, MessagesSquare, PartyPopper, type LucideIcon } from 'lucide-react'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useActivity, type ActivityItem, type ActivityKind } from '../../hooks/useActivity'
import { formatDateTime } from '../../lib/dates'
import type { Profile } from '../../lib/types'
import Avatar from '../../components/layout/Avatar'

const ICON: Record<ActivityKind, { Icon: LucideIcon; cls: string }> = {
  task: { Icon: ListPlus, cls: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-200' },
  part: { Icon: CheckCircle2, cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/25 dark:text-emerald-200' },
  finished: { Icon: PartyPopper, cls: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/25 dark:text-emerald-200' },
  comment: { Icon: MessagesSquare, cls: 'bg-sky-100 text-sky-600 dark:bg-sky-500/25 dark:text-sky-200' },
  message: { Icon: MessageSquare, cls: 'bg-sky-100 text-sky-600 dark:bg-sky-500/25 dark:text-sky-200' },
  file: { Icon: FileText, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200' },
  project: { Icon: FolderKanban, cls: 'bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-500/25 dark:text-fuchsia-200' },
  event: { Icon: CalendarDays, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200' },
}
const FILTERS: [string, string, ActivityKind[] | null][] = [
  ['Tout', 'all', null], ['Tâches', 'tasks', ['task', 'part', 'finished', 'comment']], ['Chat', 'chat', ['message']], ['Fichiers', 'files', ['file']], ['Projets et dates', 'plan', ['project', 'event']],
]

export function ActivityRow({ item, people }: { item: ActivityItem; people: Map<string, Profile> }) {
  const { Icon, cls } = ICON[item.kind]
  const p = item.actor ? people.get(item.actor) : undefined
  return (
    <li>
      <Link to={item.to} className="flex gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-50 dark:hover:bg-white/5">
        <span className={'grid h-8 w-8 shrink-0 place-items-center rounded-full ' + cls}><Icon size={16} /></span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block"><strong className="font-semibold">{item.actor ? (p?.first_name ?? 'Quelqu’un') : ''}</strong>{item.actor ? ' ' : ''}{item.title}</span>
          {item.detail && <span className="mt-0.5 block truncate text-slate-500 dark:text-slate-400">« {item.detail} »</span>}
          <span className="mt-0.5 block text-xs text-slate-400">{formatDateTime(item.at)}</span>
        </span>
        {item.actor && <span className="hidden sm:block"><Avatar profile={p} size={24} /></span>}
      </Link>
    </li>
  )
}

export default function ActivityPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: members } = useMembers(info.workspace.id)
  const { data: items = [], isLoading } = useActivity(info.workspace.id, 80)
  const [filter, setFilter] = useState('all')
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const kinds = FILTERS.find((f) => f[1] === filter)?.[2] ?? null
  const shown = kinds ? items.filter((i) => kinds.includes(i.kind)) : items
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold">Fil d’actualité</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Les dernières évolutions de l’équipe : qui a fait quoi, et quand.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrer">
        {FILTERS.map(([label, key]) => (
          <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key}
            className={'rounded-full border px-3 py-1 text-sm ' + (filter === key ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800')}>{label}</button>
        ))}
      </div>
      <ul className="card mt-4 divide-y divide-slate-100 p-1 dark:divide-slate-700/60">
        {shown.map((i) => <ActivityRow key={i.id} item={i} people={people} />)}
        {!shown.length && <li className="p-6 text-center text-sm text-slate-400">{isLoading ? 'Chargement…' : 'Rien pour l’instant : l’activité de l’équipe apparaîtra ici.'}</li>}
      </ul>
    </div>
  )
}
