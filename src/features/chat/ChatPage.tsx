import { readersOf } from '../../lib/fresh'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { tryWrite } from '../../lib/write'
import type { Channel, ChatMessage, Profile } from '../../lib/types'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useChannels, useFollows, useMessages, useUnread } from '../../hooks/useChat'
import Badge from '../../components/layout/Badge'
import { useAuth } from '../auth/AuthProvider'
import Avatar from '../../components/layout/Avatar'
import Modal from '../../components/ui/Modal'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import MessageBody from './MessageBody'
import Composer from './Composer'
import PollCard from './PollCard'
import PollModal from './PollModal'
import FileLink from '../files/FileLink'
import { uploadFile } from '../../lib/drive'

const EMOJIS = ['👍', '❤️', '😂', '🎉', '👀', '✅']

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).format(new Date(iso))
const hourLabel = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(iso))

export default function ChatPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { channelId } = useParams()
  const [showChannels, setShowChannels] = useState(false) // téléphone : liste des canaux ou conversation
  useEffect(() => { setShowChannels(false) }, [channelId])
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { session } = useAuth()
  const uid = session!.user.id
  const { data: channels = [] } = useChannels(info.workspace.id)
  const { data: unread } = useUnread()
  const { data: follows } = useFollows()
  const { data: members } = useMembers(info.workspace.id)
  const { data: projects = [] } = useProjects(info.workspace.id)
  const people = useMemo(
    () => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))),
    [members],
  )
  const channel = channels.find((c) => c.id === channelId)
  const { data: messages = [], isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useMessages(channel?.id)
  const [thread, setThread] = useState<string | null>(null)
  const [creatingTopic, setCreatingTopic] = useState(false)
  const [taskFor, setTaskFor] = useState<ChatMessage | null>(null)
  const [creatingPoll, setCreatingPoll] = useState(false)

  const top = messages.filter((m) => !m.parent_id)
  const repliesOf = (id: string) => messages.filter((m) => m.parent_id === id)
  const lastId = messages[messages.length - 1]?.id

  // repère « Nouveaux messages » : ce qui est arrivé entre ma dernière lecture et l'ouverture du canal
  const [newRange, setNewRange] = useState<{ channel: string; since: number; until: number } | null>(null)
  useEffect(() => { setNewRange(null) }, [channel?.id])
  const firstNew = newRange && newRange.channel === channel?.id
    ? top.find((m) => m.author_id !== uid && Date.parse(m.created_at) > newRange.since && Date.parse(m.created_at) <= newRange.until)?.id
    : undefined

  // « Vu par » : jusqu'où chaque membre a lu ce canal
  const { data: reads } = useQuery({
    queryKey: ['channel-readers', channel?.id],
    enabled: !!channel,
    refetchInterval: 10_000, // la lecture des autres n'arrive pas en direct
    queryFn: async () => {
      const { data, error } = await supabase.rpc('channel_readers', { p_channel: channel!.id })
      if (error) throw error
      return new Map((data as { user_id: string; last_read_at: string }[]).map((r) => [r.user_id, r.last_read_at]))
    },
  })
  const memberIds = useMemo(() => (members ?? []).map((m) => m.user_id), [members])
  const seenLine = (m: ChatMessage) => {
    if (!reads) return ''
    const { seen, all } = readersOf(m.created_at, m.author_id, reads, memberIds)
    if (all) return 'Vu par tous'
    return seen.length ? 'Vu par ' + seen.map((id) => people.get(id)?.first_name ?? 'Quelqu’un').join(', ') : 'Pas encore vu'
  }

  // marquer le canal comme lu quand on le regarde (et quand un nouveau message arrive pendant qu'on le regarde)
  useEffect(() => {
    if (!channel) return
    if (document.visibilityState !== 'visible') return
    const id = channel.id
    supabase.rpc('mark_channel_read', { p_channel: id }).then(({ data }) => {
      if (typeof data === 'string') setNewRange((r) => (r?.channel === id ? r : { channel: id, since: Date.parse(data), until: Date.now() + 5000 }))
      void qc.invalidateQueries({ queryKey: ['unread'] })
    })
    // les notifications de ce canal (cloche) sont lues aussi, puisqu'on est en train de les lire
    supabase.from('notifications').update({ read_at: new Date().toISOString() })
      .like('link', `/chat/${channel.id}%`).is('read_at', null)
      .then(() => qc.invalidateQueries({ queryKey: ['notifications'] }))
  }, [channel?.id, lastId, qc]) // eslint-disable-line react-hooks/exhaustive-deps

  // défilement : en bas à l'ouverture / à l'arrivée d'un message ; vers un message précis via ?msg=
  const bottom = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const target = search.get('msg')
  useEffect(() => { setThread(null) }, [channel?.id])
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    if (target) {
      const t = document.getElementById('msg-' + target)
      if (t) { t.scrollIntoView({ block: 'center' }); return }
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 200
    if (nearBottom || el.scrollTop === 0) bottom.current?.scrollIntoView()
  }, [lastId, channel?.id, target, isLoading, target && messages.some((m) => m.id === target)]) // eslint-disable-line react-hooks/exhaustive-deps

  // « Voir plus ancien » : on garde à l'écran le message qu'on lisait (les anciens s'ajoutent au-dessus).
  const keepFromBottom = useRef<number | null>(null)
  const firstId = messages[0]?.id
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && keepFromBottom.current !== null) { el.scrollTop = el.scrollHeight - keepFromBottom.current; keepFromBottom.current = null }
  }, [firstId])
  async function older() {
    const el = scroller.current
    keepFromBottom.current = el ? el.scrollHeight - el.scrollTop : null
    await fetchNextPage()
  }
  // lien vers un ancien message (recherche, notification) : on remonte jusqu'à le trouver
  useEffect(() => {
    if (!target || isLoading || isFetchingNextPage || !hasNextPage) return
    if (!messages.some((m) => m.id === target)) void fetchNextPage()
  }, [target, isLoading, isFetchingNextPage, hasNextPage, messages, fetchNextPage])

  if (!channelId) {
    const general = channels.find((c) => c.kind === 'general')
    return general ? <Navigate to={`/chat/${general.id}`} replace /> : <p className="text-slate-500">Chargement du chat…</p>
  }

  async function send(body: string, parentId: string | null, files: File[] = []) {
    const text = body || '📎 ' + files.map((f) => f.name).join(', ')
    const { data, error } = await supabase.from('messages').insert({ channel_id: channel!.id, author_id: uid, body: text.slice(0, 4000), parent_id: parentId }).select('id').single()
    if (error) throw new Error(frenchError(error.message))
    const failed: string[] = []
    for (const f of files) {
      try { await uploadFile(f, { messageId: data.id }) } catch (e) { failed.push(`${f.name} (${(e as Error).message})`) }
    }
    qc.invalidateQueries({ queryKey: ['messages', channel!.id] })
    qc.invalidateQueries({ queryKey: ['files'] })
    if (failed.length) throw new Error('Message envoyé, mais fichier non envoyé : ' + failed.join(' ; '))
  }

  async function react(m: ChatMessage, emoji: string) {
    const mine = m.message_reactions.some((r) => r.user_id === uid && r.emoji === emoji)
    await tryWrite(mine
      ? supabase.from('message_reactions').delete().match({ message_id: m.id, user_id: uid, emoji })
      : supabase.from('message_reactions').insert({ message_id: m.id, user_id: uid, emoji }))
    qc.invalidateQueries({ queryKey: ['messages', channel!.id] })
  }

  async function toggleFollow() {
    const now = follows?.get(channel!.id) ?? false
    await tryWrite(supabase.from('channel_follows').upsert({ channel_id: channel!.id, user_id: uid, following: !now }))
    qc.invalidateQueries({ queryKey: ['follows'] })
  }

  async function removeChannel() {
    if (!channel || !confirm(`Supprimer le canal « ${channel.name} » et tous ses messages ?`)) return
    if (!(await tryWrite(supabase.from('channels').delete().eq('id', channel.id)))) return
    qc.invalidateQueries({ queryKey: ['channels'] })
    navigate('/chat')
  }

  const grouped: { title: string; items: Channel[] }[] = [
    { title: '', items: channels.filter((c) => c.kind === 'general') },
    { title: 'Projets', items: channels.filter((c) => c.kind === 'project') },
    { title: 'Sujets', items: channels.filter((c) => c.kind === 'topic') },
  ]
  const threadParent = thread ? messages.find((m) => m.id === thread) : null
  const canDeleteChannel = channel?.kind === 'topic' && (channel.created_by === uid || info.role === 'admin')

  return (
    <div className="-m-4 flex h-[calc(100dvh-6.25rem-2px-env(safe-area-inset-top)-var(--bottom-bar))] md:-m-8">
      <nav aria-label="Canaux" className={(showChannels ? 'block' : 'hidden') + ' w-full shrink-0 overflow-y-auto border-slate-200 p-3 md:block md:w-56 md:border-r dark:border-slate-800'}>
        {grouped.map((g) => (
          <div key={g.title || 'général'} className="mb-3">
            {g.title && (
              <div className="flex items-center justify-between px-2 py-1">
                <p className="text-xs uppercase tracking-wide text-slate-400">{g.title}</p>
                {g.title === 'Sujets' && (
                  <button onClick={() => setCreatingTopic(true)} aria-label="Nouveau canal" className="rounded px-1.5 text-lg leading-none text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700">+</button>
                )}
              </div>
            )}
            {g.items.map((c) => {
              const n = unread?.get(c.id) ?? 0
              const active = c.id === channelId
              return (
                <Link key={c.id} to={`/chat/${c.id}`}
                  className={'flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ' +
                    (active ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')}>
                  <span className={'truncate ' + (n > 0 && !active ? 'font-semibold' : '')}># {c.name}</span>
                  {!active && <Badge n={n} />}
                </Link>
              )
            })}
            {g.title === 'Sujets' && g.items.length === 0 && <p className="px-2 text-xs text-slate-400">Aucun sujet pour l’instant.</p>}
          </div>
        ))}
      </nav>

      <section className={(showChannels ? 'hidden' : 'flex') + ' min-w-0 flex-1 flex-col md:flex'}>
        {!channel ? (
          <p className="p-8 text-slate-500">Canal introuvable.</p>
        ) : (
          <>
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 md:px-5 dark:border-slate-800">
              <button className="rounded-lg px-2 py-1 text-sm text-indigo-600 hover:bg-slate-100 md:hidden dark:text-indigo-400 dark:hover:bg-slate-800" onClick={() => setShowChannels(true)}>‹ Canaux</button>
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-semibold"># {channel.name}</h1>
                <p className="text-xs text-slate-400">
                  {channel.kind === 'general' ? 'Tout le groupe' : channel.kind === 'project' ? 'Canal du projet' : 'Canal libre'}
                  {channel.project_id && <> · <Link className="underline" to={`/projets/${channel.project_id}`}>ouvrir le projet</Link></>}
                </p>
              </div>
              <div className="flex gap-2">
                <button className={ghostBtn} onClick={toggleFollow} aria-pressed={!!follows?.get(channel.id)}
                  title="Reçois une notification à chaque nouveau message de ce canal">
                  {follows?.get(channel.id) ? '🔔 Canal suivi' : '🔕 Suivre ce canal'}
                </button>
                {canDeleteChannel && <button className={ghostBtn} onClick={removeChannel}>Supprimer</button>}
              </div>
            </header>

            <PinnedBar pinned={top.filter((m) => m.pinned_at)} people={people} />
            <div ref={scroller} className="flex-1 overflow-y-auto px-5 py-4" data-testid="messages">
              {isLoading && <p className="text-slate-400">Chargement…</p>}
              {hasNextPage && (
                <div className="mb-3 text-center"><button className={ghostBtn + ' text-xs'} disabled={isFetchingNextPage} onClick={() => void older()}>{isFetchingNextPage ? 'Chargement…' : 'Voir les messages plus anciens'}</button></div>
              )}
              {!isLoading && top.length === 0 && (
                <p className="mt-10 text-center text-slate-400">Aucun message ici. Écris le premier !</p>
              )}
              {top.map((m, i) => {
                const prev = top[i - 1]
                const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at)
                const sameAuthor = prev && !newDay && prev.author_id === m.author_id &&
                  new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000
                return (
                  <div key={m.id}>
                    {m.id === firstNew && <div className="my-2 flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400"><span className="h-px flex-1 bg-red-300 dark:bg-red-500/40" />Nouveaux messages<span className="h-px flex-1 bg-red-300 dark:bg-red-500/40" /></div>}
                    {newDay && <div className="my-3 text-center text-xs first-letter:uppercase text-slate-400">{dayLabel(m.created_at)}</div>}
                    <MessageRow m={m} people={people} uid={uid} isAdmin={info.role === 'admin'} compact={!!sameAuthor} highlighted={target === m.id}
                      replies={repliesOf(m.id).length}
                      seen={seenLine(m)} showSeen={i === top.length - 1 || !!m.pinned_at}
                      onReact={react} onThread={() => setThread(m.id)} onTask={() => setTaskFor(m)}
                      onChanged={() => qc.invalidateQueries({ queryKey: ['messages', channel.id] })} />
                  </div>
                )
              })}
              <div ref={bottom} />
            </div>
            <div className="border-t border-slate-200 p-4 dark:border-slate-800">
              <Composer people={people} placeholder={`Écrire dans # ${channel.name}`} onSend={(b, f) => send(b, null, f)} attachments onPoll={() => setCreatingPoll(true)} />
            </div>
          </>
        )}
      </section>

      {threadParent && channel && (
        <aside className="fixed inset-0 z-40 flex flex-col bg-slate-50 md:static md:z-auto md:w-80 md:shrink-0 md:border-l md:border-slate-200 md:bg-transparent dark:bg-slate-900 md:dark:border-slate-800 md:dark:bg-transparent" aria-label="Fil de discussion">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 className="font-semibold">Fil de discussion</h2>
            <button onClick={() => setThread(null)} aria-label="Fermer le fil" className="rounded px-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700">✕</button>
          </header>
          <div className="flex-1 overflow-y-auto px-4 py-3">
            <MessageRow m={threadParent} people={people} uid={uid} isAdmin={info.role === 'admin'} compact={false} highlighted={false} replies={0} inThread
              onReact={react} onThread={() => {}} onTask={() => setTaskFor(threadParent)}
              onChanged={() => qc.invalidateQueries({ queryKey: ['messages', channel.id] })} />
            <p className="my-3 border-t border-slate-200 pt-2 text-xs text-slate-400 dark:border-slate-700">{repliesOf(threadParent.id).length} réponse(s)</p>
            {repliesOf(threadParent.id).map((r) => (
              <MessageRow key={r.id} m={r} people={people} uid={uid} isAdmin={info.role === 'admin'} compact={false} highlighted={target === r.id} replies={0} inThread
                onReact={react} onThread={() => {}} onTask={() => setTaskFor(r)}
                onChanged={() => qc.invalidateQueries({ queryKey: ['messages', channel.id] })} />
            ))}
          </div>
          <div className="border-t border-slate-200 p-3 dark:border-slate-800">
            <Composer people={people} placeholder="Répondre…" onSend={(b, f) => send(b, threadParent.id, f)} attachments />
          </div>
        </aside>
      )}

      {creatingPoll && channel && (
        <PollModal channelId={channel.id} onClose={() => setCreatingPoll(false)} onCreated={() => qc.invalidateQueries({ queryKey: ['messages', channel.id] })} />
      )}
      {creatingTopic && (
        <TopicModal workspaceId={info.workspace.id} uid={uid} onClose={() => setCreatingTopic(false)}
          onCreated={(id) => { qc.invalidateQueries({ queryKey: ['channels'] }); navigate(`/chat/${id}`) }} />
      )}
      {taskFor && (
        <TaskFromMessage message={taskFor} projects={projects.map((p) => ({ id: p.id, name: p.name }))}
          defaultProject={channel?.project_id ?? projects[0]?.id ?? ''} onClose={() => setTaskFor(null)}
          onDone={() => { qc.invalidateQueries({ queryKey: ['messages'] }); qc.invalidateQueries({ queryKey: ['tasks'] }) }} />
      )}
    </div>
  )
}

function MessageRow({ m, people, uid, isAdmin, compact, highlighted, replies, inThread, seen, showSeen, onReact, onThread, onTask, onChanged }: {
  m: ChatMessage; people: Map<string, Profile>; uid: string; isAdmin: boolean; compact: boolean; highlighted: boolean; replies: number; inThread?: boolean; seen?: string; showSeen?: boolean
  onReact: (m: ChatMessage, e: string) => void; onThread: () => void; onTask: () => void; onChanged: () => void
}) {
  const author = people.get(m.author_id)
  const [picker, setPicker] = useState(false)
  const [editing, setEditing] = useState(false)
  const [askSeen, setAskSeen] = useState(false)
  const mine = m.author_id === uid
  const counts = new Map<string, { n: number; mine: boolean }>()
  for (const r of m.message_reactions) {
    const c = counts.get(r.emoji) ?? { n: 0, mine: false }
    counts.set(r.emoji, { n: c.n + 1, mine: c.mine || r.user_id === uid })
  }

  async function pin() {
    await tryWrite(supabase.rpc('pin_message', { p_message: m.id, p_pin: !m.pinned_at }))
    onChanged()
  }

  async function remove() {
    if (!confirm('Supprimer ce message ?')) return
    await tryWrite(supabase.from('messages').delete().eq('id', m.id))
    onChanged()
  }

  return (
    <div id={'msg-' + m.id} className={'group relative flex gap-3 rounded-lg px-2 py-1 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 ' + (highlighted ? 'bg-amber-50 dark:bg-amber-950/40' : '')}>
      <div className="w-9 shrink-0">{!compact && <Avatar profile={author} size={36} />}</div>
      <div className="min-w-0 flex-1">
        {!compact && (
          <p className="text-sm">
            <b>{author ? `${author.first_name} ${author.last_name}`.trim() : 'Ancien membre'}</b>
            <span className="ml-2 text-xs text-slate-400">{hourLabel(m.created_at)}</span>
            {m.edited_at && <span className="ml-1 text-xs text-slate-400">(modifié)</span>}
            {m.pinned_at && <span title="Message épinglé" className="ml-2 text-xs">📌</span>}
          </p>
        )}
        {editing ? (
          <Composer people={people} initial={m.body} placeholder="Modifier le message" submitLabel="Enregistrer"
            onCancel={() => setEditing(false)}
            onSend={async (b) => {
              const { error } = await supabase.from('messages').update({ body: b }).eq('id', m.id)
              if (error) throw new Error(frenchError(error.message))
              setEditing(false); onChanged()
            }} />
        ) : (
          m.poll
            ? <PollCard poll={m.poll} uid={uid} canClose={m.poll.created_by === uid || isAdmin} onChanged={onChanged} />
            : !(m.files.length > 0 && m.body.startsWith('📎 ')) && <p className="whitespace-pre-wrap break-words text-sm"><MessageBody body={m.body} people={people} /></p>
        )}
        {!editing && m.files.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-2">{m.files.map((f) => <FileLink key={f.id} file={f} />)}</div>
        )}
        {m.task && (
          <Link to={`/projets/${m.task.project_id}?tache=${m.task.id}`} className="mt-1 inline-block rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700 hover:underline dark:bg-emerald-950 dark:text-emerald-300">
            ✅ Tâche créée — ouvrir
          </Link>
        )}
        {(counts.size > 0 || replies > 0) && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {[...counts.entries()].map(([emoji, c]) => (
              <button key={emoji} onClick={() => onReact(m, emoji)} aria-pressed={c.mine}
                className={'rounded-full border px-2 py-0.5 text-xs ' + (c.mine ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950' : 'border-slate-300 dark:border-slate-600')}>
                {emoji} {c.n}
              </button>
            ))}
            {replies > 0 && !inThread && (
              <button onClick={onThread} className="ml-1 text-xs text-indigo-600 hover:underline dark:text-indigo-400">💬 {replies} réponse{replies > 1 ? 's' : ''}</button>
            )}
          </div>
        )}
        {seen && (showSeen || askSeen) && <p className="mt-0.5 text-right text-[11px] text-slate-400" data-testid="seen">{seen}</p>}
      </div>
      {!editing && (
        <div className="absolute -top-3 right-2 hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 text-sm shadow-sm group-hover:flex focus-within:flex dark:border-slate-600 dark:bg-slate-800">
          {picker ? EMOJIS.map((e) => (
            <button key={e} onClick={() => { onReact(m, e); setPicker(false) }} className="rounded px-1 hover:bg-slate-100 dark:hover:bg-slate-700">{e}</button>
          )) : (
            <>
              <button aria-label="Réagir" title="Réagir" onClick={() => setPicker(true)} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">😊</button>
              {!inThread && <button aria-label="Répondre dans un fil" title="Répondre dans un fil" onClick={onThread} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">💬</button>}
              {seen && <button aria-label="Qui a vu ce message" title="Qui a vu ce message" aria-pressed={askSeen} onClick={() => setAskSeen((v) => !v)} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">👁️</button>}
              {!m.task_id && <button aria-label="Créer une tâche" title="Créer une tâche" onClick={onTask} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">✅</button>}
              {!inThread && <button aria-label={m.pinned_at ? 'Désépingler' : 'Épingler en haut du canal'} title={m.pinned_at ? 'Désépingler' : 'Épingler en haut du canal'} onClick={pin} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">{m.pinned_at ? '📍' : '📌'}</button>}
              {mine && !m.poll && <button aria-label="Modifier" title="Modifier" onClick={() => setEditing(true)} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">✏️</button>}
              {mine && <button aria-label="Supprimer" title="Supprimer" onClick={remove} className="rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-700">🗑️</button>}
            </>
          )}
        </div>
      )}
    </div>
  )
}

// Messages épinglés : une consigne, un lien ou un code reste visible en haut du canal.
function PinnedBar({ pinned, people }: { pinned: ChatMessage[]; people: Map<string, Profile> }) {
  const [open, setOpen] = useState(false)
  if (pinned.length === 0) return null
  const sorted = [...pinned].sort((a, b) => (b.pinned_at ?? '').localeCompare(a.pinned_at ?? ''))
  const preview = (m: ChatMessage) => (m.poll ? '📊 ' + m.poll.question : m.body).replace(/\s+/g, ' ')
  const go = (id: string) => document.getElementById('msg-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  return (
    <div className="border-b border-slate-200 bg-amber-50/60 px-4 py-2 text-sm dark:border-slate-800 dark:bg-amber-950/20" aria-label="Messages épinglés">
      <button className="flex w-full items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>📌</span>
        <span className="min-w-0 flex-1 truncate"><b>{pinned.length > 1 ? `${pinned.length} messages épinglés` : 'Message épinglé'}</b>{!open && <span className="text-slate-500"> · {preview(sorted[0])}</span>}</span>
        <span className="text-xs text-slate-400">{open ? 'Réduire' : 'Voir'}</span>
      </button>
      {open && (
        <ul className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto">
          {sorted.map((m) => (
            <li key={m.id}>
              <button className="block w-full rounded-lg px-2 py-1 text-left hover:bg-amber-100/70 dark:hover:bg-amber-950/40" onClick={() => go(m.id)}>
                <span className="text-xs text-slate-500">{people.get(m.author_id)?.first_name ?? 'Ancien membre'} · </span>
                <span className="line-clamp-2">{preview(m)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TopicModal({ workspaceId, uid, onClose, onCreated }: { workspaceId: string; uid: string; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal title="Nouveau canal" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={async (e) => {
        e.preventDefault()
        const { data, error } = await supabase.from('channels')
          .insert({ workspace_id: workspaceId, name: name.trim(), kind: 'topic', created_by: uid }).select('id').single()
        if (error) return setError(frenchError(error.message))
        onClose(); onCreated(data.id)
      }}>
        <label className="text-sm">Nom du canal (ex. idées, révisions, logistique)
          <input autoFocus required maxLength={60} className={inputCls + ' mt-1'} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className={primaryBtn} disabled={!name.trim()}>Créer le canal</button>
      </form>
    </Modal>
  )
}

function TaskFromMessage({ message, projects, defaultProject, onClose, onDone }: {
  message: ChatMessage; projects: { id: string; name: string }[]; defaultProject: string; onClose: () => void; onDone: () => void
}) {
  const [project, setProject] = useState(defaultProject)
  const [title, setTitle] = useState(message.body.split('\n')[0].slice(0, 120))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Créer une tâche à partir du message" onClose={onClose}>
      {projects.length === 0 ? <p className="text-sm text-slate-500">Crée d’abord un projet pour y ajouter des tâches.</p> : (
        <form className="flex flex-col gap-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setError(null)
          const { error } = await supabase.rpc('create_task_from_message', { p_message: message.id, p_project: project, p_title: title })
          setBusy(false)
          if (error) return setError(frenchError(error.message))
          onDone(); onClose()
        }}>
          <label className="text-sm">Projet
            <select className={inputCls + ' mt-1'} value={project} onChange={(e) => setProject(e.target.value)}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="text-sm">Titre de la tâche
            <input required maxLength={200} className={inputCls + ' mt-1'} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-500 dark:bg-slate-900">Le message complet sera copié dans la description de la tâche.</p>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button className={primaryBtn} disabled={busy || !title.trim()}>Créer la tâche</button>
        </form>
      )}
    </Modal>
  )
}
