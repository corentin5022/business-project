import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../features/auth/AuthProvider'
import { sectionOfPage } from '../lib/badges'
import type { Fresh } from '../lib/fresh'

// Nouveautés non vues par section. La page ouverte (et visible à l'écran) passe sa section en « vue » ;
// on garde la date de la visite précédente tant qu'on y reste, pour étiqueter les nouveautés.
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
      const rows = data as { section: string; unread: number; since?: string }[]
      return {
        counts: new Map(rows.map((r) => [r.section, Number(r.unread)])),
        since: new Map(rows.map((r) => [r.section, r.since])),
      }
    },
  })
  const section = sectionOfPage(pathname)
  const pending = section ? data?.counts.get(section) ?? 0 : 0
  const since = section ? data?.since.get(section) : undefined
  const [fresh, setFresh] = useState<Fresh>(null)

  useEffect(() => { setFresh(null) }, [section]) // à déclarer avant l'effet suivant

  useEffect(() => {
    if (!section || pending === 0) return
    const mark = () => {
      if (document.visibilityState !== 'visible') return
      if (since) setFresh((f) => (f?.section === section ? f : { section, since }))
      void supabase.rpc('mark_section_seen', { p_section: section }).then(() => qc.invalidateQueries({ queryKey: ['section-unread'] }))
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [section, pending, since, qc])

  return { counts: data?.counts, fresh }
}
