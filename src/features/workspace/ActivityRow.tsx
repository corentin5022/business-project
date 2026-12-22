import { Link } from 'react-router-dom'
import { CalendarDays, CheckCircle2, FileText, FolderKanban, ListPlus, Megaphone, MessageSquare, MessagesSquare, PartyPopper, type LucideIcon } from 'lucide-react'
import type { ActivityItem, ActivityKind } from '../../hooks/useActivity'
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
  post: { Icon: Megaphone, cls: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-200' },
  event: { Icon: CalendarDays, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200' },
}
export default function ActivityRow({ item, people }: { item: ActivityItem; people: Map<string, Profile> }) {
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
