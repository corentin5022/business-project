import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export type ActivityKind = 'task' | 'part' | 'finished' | 'comment' | 'message' | 'file' | 'project' | 'event' | 'post'
export type ActivityItem = { id: string; kind: ActivityKind; at: string; actor: string | null; title: string; detail?: string; to: string }

const cut = (s: string, n = 90) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t }
const safe = async <T,>(p: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => { try { const r = await p; return r.error ? [] : r.data ?? [] } catch { return [] } }

// Fil d'actualité : ce que l'équipe a fait récemment (tâches, parts cochées, messages, fichiers…).
export function useActivity(workspaceId: string | undefined, limit = 60) {
  return useQuery({
    queryKey: ['activity', workspaceId ?? '', limit],
    enabled: !!workspaceId,
    queryFn: async (): Promise<ActivityItem[]> => {
      const N = 40
      const [tasks, parts, comments, messages, files, projects, events, posts] = await Promise.all([
        safe(supabase.from('tasks').select('id,title,project_id,created_by,created_at,updated_at,status').order('updated_at', { ascending: false }).limit(N)),
        safe(supabase.from('task_assignees').select('user_id,done_at,done_note,task_id,tasks(title,project_id)').not('done_at', 'is', null).order('done_at', { ascending: false }).limit(N)),
        safe(supabase.from('task_comments').select('id,author_id,body,created_at,task_id,tasks(title,project_id)').order('created_at', { ascending: false }).limit(N)),
        safe(supabase.from('messages').select('id,author_id,body,created_at,channels(name)').order('created_at', { ascending: false }).limit(N)),
        safe(supabase.from('files').select('id,name,url,uploaded_by,created_at,project_id').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(N)),
        safe(supabase.from('projects').select('id,name,created_by,created_at').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(10)),
        safe(supabase.from('calendar_events').select('id,title,created_by,created_at,starts_at').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(20)),
        safe(supabase.from('posts').select('id,author_id,body,link_name,file_id,created_at').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(N)),
      ])
      type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
      const out: ActivityItem[] = []
      for (const t of tasks as Row[]) {
        out.push({ id: 'tc' + t.id, kind: 'task', at: t.created_at, actor: t.created_by, title: `a créé la tâche « ${t.title} »`, to: `/projets/${t.project_id}` })
        if (t.status === 'done') out.push({ id: 'tf' + t.id, kind: 'finished', at: t.updated_at, actor: null, title: `La tâche « ${t.title} » est terminée`, to: `/projets/${t.project_id}` })
      }
      for (const a of parts as Row[]) out.push({ id: `pt${a.task_id}${a.user_id}`, kind: 'part', at: a.done_at, actor: a.user_id, title: `a fini sa part de « ${a.tasks?.title ?? 'une tâche'} »`, detail: a.done_note || undefined, to: `/projets/${a.tasks?.project_id ?? ''}` })
      for (const c of comments as Row[]) out.push({ id: 'cm' + c.id, kind: 'comment', at: c.created_at, actor: c.author_id, title: `a commenté « ${c.tasks?.title ?? 'une tâche'} »`, detail: cut(c.body), to: `/projets/${c.tasks?.project_id ?? ''}` })
      for (const m of messages as Row[]) out.push({ id: 'ms' + m.id, kind: 'message', at: m.created_at, actor: m.author_id, title: `a écrit dans #${m.channels?.name ?? 'chat'}`, detail: cut(m.body), to: '/chat' })
      // un fichier joint à une publication n'est pas annoncé deux fois
      const published = new Set((posts as Row[]).map((p) => p.file_id))
      for (const f of files as Row[]) if (!published.has(f.id)) out.push({ id: 'fl' + f.id, kind: 'file', at: f.created_at, actor: f.uploaded_by, title: `a ajouté le ${f.url ? 'raccourci' : 'fichier'} « ${f.name} »`, to: '/fichiers' })
      for (const p of posts as Row[]) out.push({ id: 'po' + p.id, kind: 'post', at: p.created_at, actor: p.author_id, title: 'a publié dans le fil', detail: cut(p.body || p.link_name || '') || undefined, to: '/actualite' })
      for (const p of projects as Row[]) out.push({ id: 'pr' + p.id, kind: 'project', at: p.created_at, actor: p.created_by, title: `a créé le projet « ${p.name} »`, to: `/projets/${p.id}` })
      for (const e of events as Row[]) out.push({ id: 'ev' + e.id, kind: 'event', at: e.created_at, actor: e.created_by, title: `a ajouté l’événement « ${e.title} »`, to: '/calendrier' })
      return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
    },
    staleTime: 30_000,
  })
}
