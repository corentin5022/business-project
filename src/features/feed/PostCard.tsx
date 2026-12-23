import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { MessageCircle, ThumbsUp, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { Post } from '../../hooks/usePosts'
import { fetchFileBlob } from '../../lib/drive'
import { timeAgo } from '../../lib/dates'
import { tryWrite } from '../../lib/write'
import { inputCls } from '../../lib/ui'
import type { FileRow, Profile } from '../../lib/types'
import Avatar from '../../components/layout/Avatar'
import MessageBody from '../chat/MessageBody'
import FileLink from '../files/FileLink'
import PreviewModal from '../files/PreviewModal'
import LinkPreview from './LinkPreview'
import { NewTag } from '../../components/Fresh'

// Photo affichée directement dans le fil ; les autres fichiers gardent leur étiquette.
function Attachment({ file }: { file: FileRow }) {
  const image = /^image\/(png|jpe?g|gif|webp)$/.test(file.mime_type ?? '')
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(false)
  useEffect(() => {
    if (!image) return
    let dead = false, made = ''
    fetchFileBlob(file.id).then((b) => { made = URL.createObjectURL(b); if (dead) URL.revokeObjectURL(made); else setSrc(made) }).catch(() => { if (!dead) setFailed(true) })
    return () => { dead = true; if (made) URL.revokeObjectURL(made) }
  }, [file.id, image])

  if (!image || failed) return <div><FileLink file={file} /></div>
  return (
    <>
      <button type="button" className="block w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-900" aria-label={`Agrandir ${file.name}`} onClick={() => setZoom(true)}>
        {src ? <img src={src} alt={file.name} className="mx-auto max-h-[28rem] w-auto max-w-full" /> : <span className="block py-16 text-sm text-slate-400">Chargement de l’image…</span>}
      </button>
      {zoom && <PreviewModal file={file} onClose={() => setZoom(false)} />}
    </>
  )
}

export default function PostCard({ post, people, uid, isAdmin }: { post: Post; people: Map<string, Profile>; uid: string; isAdmin: boolean }) {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['posts'] })
  const [comment, setComment] = useState('')
  const [all, setAll] = useState(false)
  const [sending, setSending] = useState(false)
  const author = post.author_id ? people.get(post.author_id) : undefined
  const liked = post.post_likes.some((l) => l.user_id === uid)
  const likers = post.post_likes.map((l) => people.get(l.user_id)?.first_name ?? 'Quelqu’un').join(', ')
  const comments = all ? post.post_comments : post.post_comments.slice(-2)

  async function like() {
    await tryWrite(liked
      ? supabase.from('post_likes').delete().match({ post_id: post.id, user_id: uid })
      : supabase.from('post_likes').insert({ post_id: post.id, user_id: uid }))
    refresh()
  }
  async function send() {
    if (!comment.trim() || sending) return
    setSending(true)
    const ok = await tryWrite(supabase.from('post_comments').insert({ post_id: post.id, author_id: uid, body: comment.trim() }))
    setSending(false)
    if (!ok) return // le commentaire reste écrit
    setComment(''); refresh()
  }
  async function remove() {
    if (!window.confirm(post.file ? 'Supprimer cette publication ? Le fichier joint reste dans Fichiers.' : 'Supprimer cette publication ?')) return
    await tryWrite(supabase.from('posts').delete().eq('id', post.id))
    refresh()
  }

  return (
    <article className="card flex flex-col gap-3 p-4" aria-label={`Publication de ${author?.first_name ?? 'quelqu’un'}`}>
      <header className="flex items-center gap-3">
        <Avatar profile={author} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{author ? `${author.first_name} ${author.last_name}` : 'Ancien membre'}<NewTag section="actualite" at={post.created_at} by={post.author_id} /></span>
          <span className="block text-xs text-slate-400">{timeAgo(post.created_at)}</span>
        </span>
        {(isAdmin || post.author_id === uid) && <button className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10" aria-label="Supprimer la publication" onClick={() => void remove()}><Trash2 size={15} /></button>}
      </header>

      {post.body && <p className="whitespace-pre-wrap break-words text-[0.95rem] leading-relaxed"><MessageBody body={post.body} people={people} /></p>}
      {post.url && <LinkPreview url={post.url} name={post.link_name} />}
      {post.file && <Attachment file={post.file} />}

      <div className="flex items-center gap-2 border-t border-slate-100 pt-2 text-sm dark:border-slate-700/60">
        <button className={'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium ' + (liked ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5')} aria-pressed={liked} title={likers} onClick={() => void like()}>
          <ThumbsUp size={15} /> J’aime{post.post_likes.length > 0 && <span className="tnum">· {post.post_likes.length}</span>}
        </button>
        <span className="inline-flex items-center gap-1.5 px-2 text-slate-400"><MessageCircle size={15} /> {post.post_comments.length}</span>
      </div>

      {post.post_comments.length > comments.length && <button className="self-start text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-300" onClick={() => setAll(true)}>Voir les {post.post_comments.length} commentaires</button>}
      {comments.map((c) => (
        <div key={c.id} className="flex items-start gap-2">
          <Avatar profile={c.author_id ? people.get(c.author_id) : undefined} size={26} />
          <div className="min-w-0 flex-1 rounded-xl bg-slate-50 px-3 py-1.5 text-sm dark:bg-white/5">
            <span className="text-xs"><b className="font-semibold">{(c.author_id && people.get(c.author_id)?.first_name) || 'Quelqu’un'}</b> <NewTag section="actualite" at={c.created_at} by={c.author_id} /> <span className="text-slate-400">· {timeAgo(c.created_at)}</span></span>
            <p className="whitespace-pre-wrap break-words"><MessageBody body={c.body} people={people} /></p>
          </div>
          {(isAdmin || c.author_id === uid) && <button className="px-1 text-slate-300 hover:text-red-600" aria-label="Supprimer le commentaire" onClick={async () => { await tryWrite(supabase.from('post_comments').delete().eq('id', c.id)); refresh() }}>✕</button>}
        </div>
      ))}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <input className={inputCls} maxLength={2000} placeholder="Écrire un commentaire…" aria-label="Commentaire" value={comment} onChange={(e) => setComment(e.target.value)} />
        {comment.trim() && <button className="shrink-0 text-sm font-semibold text-indigo-600 dark:text-indigo-300" type="submit" disabled={sending}>Envoyer</button>}
      </form>
    </article>
  )
}
