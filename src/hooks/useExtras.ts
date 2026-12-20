import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Absence } from '../lib/absences'

export type Idea = {
  id: string; workspace_id: string; title: string; body: string; status: 'open' | 'retained' | 'rejected'
  task_id: string | null; created_by: string | null; created_at: string
  idea_votes: { user_id: string }[]
}
export type TrashItem = { id: string; workspace_id: string; kind: 'task' | 'note' | 'project'; label: string; deleted_by: string | null; deleted_at: string }
export type Reminder = { id: string; title: string; link: string | null; remind_at: string; sent_at: string | null }

export function useAbsences(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['absences', workspaceId ?? ''],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('absences').select('*').eq('workspace_id', workspaceId!).order('starts_on').limit(500)
      if (error) throw error
      return data as Absence[]
    },
  })
}

export function useIdeas(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['ideas', workspaceId ?? ''],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('ideas').select('*, idea_votes(user_id)').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(500)
      if (error) throw error
      return data as Idea[]
    },
  })
}

export function useTrash(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['trash', workspaceId ?? ''],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('trash').select('id, workspace_id, kind, label, deleted_by, deleted_at').eq('workspace_id', workspaceId!).order('deleted_at', { ascending: false }).limit(300)
      if (error) throw error
      return data as TrashItem[]
    },
  })
}

/** Mes rappels pas encore envoyés (filtrés ensuite par lien si besoin). */
export function useMyReminders() {
  return useQuery({
    queryKey: ['reminders'],
    queryFn: async () => {
      const { data, error } = await supabase.from('reminders').select('id, title, link, remind_at, sent_at').is('sent_at', null).order('remind_at').limit(200)
      if (error) throw error
      return data as Reminder[]
    },
  })
}
