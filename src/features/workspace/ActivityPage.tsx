import { useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { usePosts, type Post } from '../../hooks/usePosts'
import PostCard from '../feed/PostCard'
import PostComposer from '../feed/PostComposer'
import { Link } from 'react-router-dom'
import { CalendarDays, CheckCircle2, FileText, FolderKanban, ListPlus, Megaphone, MessageSquare, MessagesSquare, PartyPopper, type LucideIcon } from 'lucide-react'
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
  post: { Icon: Megaphone, cls: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/25 dark:text-indigo-200' },
  event: { Icon: CalendarDays, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200' },
}
const FILTERS: [string, string, ActivityKind[] | null][] = [
  ['Tout', 'all', null], ['Publications', 'posts', ['post']], ['Tâches', 'tasks', ['task', 'part', 'finished', 'comment']], ['Chat', 'chat', ['message']], ['Fichiers', 'files', ['file']], ['Projets et dates', 'plan', ['project', 'event']],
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

type Entry = { at: string; post: Post } | { at: string; events: ActivityItem[] }

export default function ActivityPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const uid = useAuth().session!.user.id
  const { data: members } = useMembers(ws)
  const { data: items = [], isLoading } = useActivity(ws, 80)
  const { data: posts = [], isLoading: loadingPosts, error } = usePosts(ws)
  const [filter, setFilter] = useState('all')
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const kinds = FILTERS.find((f) => f[1] === filter)?.[2] ?? null

  // Publications en cartes, évènements regroupés en petites lignes entre elles, le tout du plus récent au plus ancien.
  const feed = useMemo(() => {
    const all = [
      ...(!kinds || kinds.includes('post') ? posts.map((p) => ({ at: p.created_at, post: p as Post | null, item: null as ActivityItem | null })) : []),
      ...items.filter((i) => i.kind !== 'post' && (!kinds || kinds.includes(i.kind))).map((i) => ({ at: i.at, post: null, item: i })),
    ].sort((a, b) => b.at.localeCompare(a.at))
    const out: Entry[] = []
    for (const x of all) {
      const last = out[out.length - 1]
      if (x.post) out.push({ at: x.at, post: x.post })
      else if (last && 'events' in last) last.events.push(x.item!)
      else out.push({ at: x.at, events: [x.item!] })
    }
    return out
  }, [posts, items, kinds])

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">Fil d’actualité</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Ce que l’équipe partage et fait avancer.</p>
      <PostComposer ws={ws} uid={uid} />
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filtrer">
        {FILTERS.map(([label, key]) => (
          <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key}
            className={'rounded-full border px-3 py-1 text-sm ' + (filter === key ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800')}>{label}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {error && <p role="alert" className="card p-4 text-sm text-red-600 dark:text-red-400">Les publications n’ont pas pu être chargées. Recharge la page.</p>}
        {feed.map((e) => ('post' in e
          ? <PostCard key={e.post.id} post={e.post} people={people} uid={uid} isAdmin={info.role === 'admin'} />
          : <ul key={e.events[0].id} className="card divide-y divide-slate-100 p-1 dark:divide-slate-700/60">{e.events.map((i) => <ActivityRow key={i.id} item={i} people={people} />)}</ul>))}
        {!feed.length && <p className="card p-6 text-center text-sm text-slate-400">{isLoading || loadingPosts ? 'Chargement…' : filter === 'posts' ? 'Aucune publication. Écris la première !' : 'Rien pour l’instant : l’activité de l’équipe apparaîtra ici.'}</p>}
      </div>
    </div>
  )
}
