import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { CalendarEventRow } from '../lib/types'

// Événements importants du calendrier (visibles par tout le groupe).
export function useCalendarEvents(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['calendar-events', workspaceId ?? ''],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from('calendar_events').select('*').eq('workspace_id', workspaceId!).order('starts_at').limit(1000)
      if (error) throw error
      return data as CalendarEventRow[]
    },
  })
}
