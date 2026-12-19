import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export type RecentMessage = { id: string; channel_id: string; author_id: string; body: string; created_at: string }

// Derniers messages de tous les canaux auxquels j'ai accès.
export function useRecentMessages(limit = 6) {
  return useQuery({
    queryKey: ['messages', 'recent', limit],
    queryFn: async () => {
      const { data, error } = await supabase.from('messages').select('id, channel_id, author_id, body, created_at')
        .order('created_at', { ascending: false }).limit(limit)
      if (error) throw error
      return data as RecentMessage[]
    },
  })
}
