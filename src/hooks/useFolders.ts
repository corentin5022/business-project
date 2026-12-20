import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { FolderRow } from '../lib/types'

// Dossiers de la page Fichiers (tous ceux de l'espace ; ils sont peu nombreux).
export function useFolders(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['folders', workspaceId ?? ''],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('file_folders').select('*').eq('workspace_id', workspaceId!).order('name').limit(1000)
      if (error) throw error
      return data as FolderRow[]
    },
  })
}
