import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { CanvaLink } from '../lib/types'

export function useCanvaLinks(scope: { projectId?: string; taskId?: string }) {
  return useQuery({
    queryKey: ['canva', scope.projectId ?? null, scope.taskId ?? null],
    enabled: !!(scope.projectId || scope.taskId),
    queryFn: async () => {
      let q = supabase.from('canva_links').select('*').order('created_at', { ascending: false })
      q = scope.taskId ? q.eq('task_id', scope.taskId) : q.eq('project_id', scope.projectId!)
      const { data, error } = await q
      if (error) throw error
      return data as CanvaLink[]
    },
  })
}
