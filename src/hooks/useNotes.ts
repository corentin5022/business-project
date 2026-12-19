import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { NoteFull, NoteRow } from '../lib/types'

const LIST = 'id, workspace_id, project_id, title, text_content, created_by, updated_by, created_at, updated_at'

export function useNotes(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['notes', workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('notes').select(LIST).eq('workspace_id', workspaceId!).order('updated_at', { ascending: false })
      if (error) throw error
      return data as NoteRow[]
    },
  })
}

// Note complète (avec son contenu) : ne sert qu'à l'ouverture de l'éditeur.
export function useNote(id: string | undefined) {
  return useQuery({
    queryKey: ['note-doc', id],
    enabled: !!id,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase.from('notes').select(LIST + ', ydoc').eq('id', id!).maybeSingle()
      if (error) throw error
      return data as NoteFull | null
    },
  })
}
