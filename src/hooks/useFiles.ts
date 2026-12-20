import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { FileRow } from '../lib/types'

// Liste des fichiers « posés » (hors pièces jointes de chat), filtrée par projet, tâche ou espace entier.
export function useFiles(opts: { workspaceId?: string; projectId?: string; taskId?: string; generalOnly?: boolean }) {
  const key = ['files', opts.workspaceId ?? '', opts.projectId ?? '', opts.taskId ?? '', opts.generalOnly ?? false]
  return useQuery({
    queryKey: key,
    enabled: !!(opts.workspaceId || opts.projectId || opts.taskId),
    queryFn: async () => {
      let q = supabase.from('files').select('*').order('created_at', { ascending: false }).limit(2000)
      if (opts.taskId) q = q.eq('task_id', opts.taskId)
      else if (opts.projectId) q = q.eq('project_id', opts.projectId).is('task_id', null).is('message_id', null)
      else if (opts.generalOnly) q = q.eq('workspace_id', opts.workspaceId!).is('project_id', null).is('message_id', null)
      else q = q.eq('workspace_id', opts.workspaceId!)
      const { data, error } = await q
      if (error) throw error
      return data as FileRow[]
    },
  })
}
