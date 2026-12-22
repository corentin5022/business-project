import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { LIVE_KEYS } from '../lib/realtimeKeys'

// Écoute la base en direct : dès qu'un collègue modifie quelque chose, on recharge les données concernées.
export function useRealtimeSync() {
  const qc = useQueryClient()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const waiting = new Set<string>()
    const refresh = (table: string) => {
      for (const key of LIVE_KEYS[table]) waiting.add(key)
      clearTimeout(timer)
      timer = setTimeout(() => {
        const keys = new Set(waiting)
        waiting.clear()
        void qc.invalidateQueries({ predicate: (q) => keys.has(String(q.queryKey[0])) })
      }, 250)
    }
    let channel = supabase.channel('db-changes')
    for (const table of Object.keys(LIVE_KEYS))
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => refresh(table))
    // après une coupure réseau, des changements ont pu être manqués : on recharge tout ce qui est suivi
    let lost = false
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') { lost = true; return }
      if (lost) { lost = false; Object.keys(LIVE_KEYS).forEach(refresh) }
    })
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [qc])
}
