import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export type SearchKind = 'task' | 'message' | 'file' | 'note' | 'canva'
export type SearchHit = {
  kind: SearchKind
  id: string
  title: string
  snippet: string
  project_id: string | null
  channel_id: string | null
  task_id: string | null
  created_at: string
  rank: number
}

export function useSearch(query: string) {
  const q = query.trim()
  return useQuery({
    queryKey: ['search', q],
    enabled: q.length >= 2,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('search_all', { p_query: q })
      if (error) throw error
      return data as SearchHit[]
    },
  })
}
