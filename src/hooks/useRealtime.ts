import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

const TABLES = [
  'files', 'file_folders', 'calendar_events', 'notes', 'canva_links', 'projects', 'project_members', 'tasks', 'task_assignees', 'task_dependencies',
  'subtasks', 'task_comments', 'task_deadline_history',
  'channels', 'channel_follows', 'messages', 'message_reactions', 'polls', 'poll_options', 'poll_votes',
  'absences', 'ideas', 'idea_votes', 'reminders', 'trash', 'bp_data', 'bp_questions', 'posts', 'post_comments', 'post_likes',
]
const STABLE = ['schedule', 'profile', 'workspace', 'members', 'note-doc']

// Écoute la base en direct : dès qu'un collègue modifie quelque chose, on recharge les données affichées.
export function useRealtimeSync() {
  const qc = useQueryClient()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(
        () => qc.invalidateQueries({ predicate: (q) => !STABLE.includes(String(q.queryKey[0])) }),
        250,
      )
    }
    let channel = supabase.channel('db-changes')
    for (const table of TABLES)
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
    channel.subscribe()
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [qc])
}
