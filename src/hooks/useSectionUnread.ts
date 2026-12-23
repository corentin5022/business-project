import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../features/auth/AuthProvider'
import { sectionOfPage } from '../lib/badges'

// Nouveautés non vues par section. La page ouverte (et visible à l'écran) passe sa section en « vue ».
export function useSectionUnread(pathname: string) {
  const { session } = useAuth()
  const qc = useQueryClient()
  const { data } = useQuery({
    queryKey: ['section-unread', session?.user.id],
    enabled: !!session,
    refetchInterval: 60_000, // l'arrivée d'un membre n'est pas suivie en direct
    queryFn: async () => {
      const { data, error } = await supabase.rpc('section_unread')
      if (error) throw error
      return new Map((data as { section: string; unread: number }[]).map((r) => [r.section, Number(r.unread)]))
    },
  })
  const section = sectionOfPage(pathname)
  const pending = section ? data?.get(section) ?? 0 : 0

  useEffect(() => {
    if (!section || pending === 0) return
    const mark = () => {
      if (document.visibilityState !== 'visible') return
      void supabase.rpc('mark_section_seen', { p_section: section }).then(() => qc.invalidateQueries({ queryKey: ['section-unread'] }))
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [section, pending, qc])

  return data ?? new Map<string, number>()
}
