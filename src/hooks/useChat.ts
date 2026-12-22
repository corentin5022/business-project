import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../features/auth/AuthProvider'
import type { Channel, ChatMessage } from '../lib/types'

export function useChannels(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['channels', workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('channels').select('*').eq('workspace_id', workspaceId!).order('created_at')
      if (error) throw error
      return data as Channel[]
    },
  })
}

// Nombre de messages non lus par canal
export function useUnread() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['unread', session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('channel_unread')
      if (error) throw error
      return new Map((data as { channel_id: string; unread: number }[]).map((r) => [r.channel_id, Number(r.unread)]))
    },
  })
}

// Canaux que je suis (reçoit les notifications)
export function useFollows() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['follows', session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('channel_follows').select('channel_id, following')
      if (error) throw error
      return new Map((data as { channel_id: string; following: boolean }[]).map((r) => [r.channel_id, r.following]))
    },
  })
}

export const PAGE = 300

// Les messages du canal, par paquets de 300 : les plus récents d'abord, puis « voir plus ancien ».
export function useMessages(channelId: string | undefined) {
  return useInfiniteQuery({
    queryKey: ['messages', channelId],
    enabled: !!channelId,
    initialPageParam: null as string | null, // date du plus ancien message déjà chargé
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('messages')
        .select('*, message_reactions(user_id, emoji), task:tasks(id, project_id), files(id, name, mime_type, size_bytes), poll:polls(id, question, multiple, closed, created_by, poll_options(id, label, position), poll_votes(option_id, user_id))')
        .eq('channel_id', channelId!)
        .order('created_at', { ascending: false })
        .limit(PAGE)
      if (pageParam) q = q.lt('created_at', pageParam)
      const { data, error } = await q
      if (error) throw error
      return data as unknown as ChatMessage[]
    },
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1].created_at : undefined),
    select: (data) => data.pages.flat().reverse(),
  })
}
