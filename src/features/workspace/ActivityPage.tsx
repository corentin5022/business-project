import { useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { usePosts, type Post } from '../../hooks/usePosts'
import PostCard from '../feed/PostCard'
import PostComposer from '../feed/PostComposer'
import ActivityRow from './ActivityRow'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useActivity, type ActivityItem, type ActivityKind } from '../../hooks/useActivity'
import type { Profile } from '../../lib/types'

const FILTERS: [string, string, ActivityKind[] | null][] = [
  ['Tout', 'all', null], ['Publications', 'posts', ['post']], ['Tâches', 'tasks', ['task', 'part', 'finished', 'comment']], ['Chat', 'chat', ['message']], ['Fichiers', 'files', ['file']], ['Projets et dates', 'plan', ['project', 'event']],
]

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
