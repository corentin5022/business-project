import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { FileRow } from '../lib/types'

export type Post = {
  id: string
  author_id: string | null
  body: string
  url: string | null
  link_name: string | null
  created_at: string
  file: FileRow | null
  post_comments: { id: string; author_id: string | null; body: string; created_at: string }[]
  post_likes: { user_id: string }[]
}

// Les publications du fil, les plus récentes d'abord.
export function usePosts(workspaceId: string) {
  return useQuery({
    queryKey: ['posts', workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('posts')
        .select('id, author_id, body, url, link_name, created_at, file:files(*), post_comments(id, author_id, body, created_at), post_likes(user_id)')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false })
        .order('created_at', { referencedTable: 'post_comments' })
        .limit(50)
      if (error) throw error
      return data as unknown as Post[]
    },
  })
}
