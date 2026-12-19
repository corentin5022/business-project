import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../features/auth/AuthProvider'
import { showDesktopNotification } from '../lib/desktopNotify'
import { NOTIF_TYPES, defaultChannels, type AppNotification, type Channels, type NotifType } from '../lib/notificationTypes'

export function useNotifications(onlyInApp = true) {
  const { session } = useAuth()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['notifications', uid, onlyInApp],
    enabled: !!uid,
    queryFn: async () => {
      let q = supabase.from('notifications').select('id, type, title, body, link, read_at, created_at, desktop')
        .eq('user_id', uid!).order('created_at', { ascending: false }).limit(100)
      if (onlyInApp) q = q.eq('in_app', true)
      const { data, error } = await q
      if (error) throw error
      return data as AppNotification[]
    },
  })
}

// Écoute les nouvelles notifications en direct : met la cloche à jour + affiche la notification système.
export function useNotificationListener() {
  const { session } = useAuth()
  const uid = session?.user.id
  const qc = useQueryClient()
  const navigate = useNavigate()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel('my-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (payload) => {
        qc.invalidateQueries({ queryKey: ['notifications'] })
        const n = payload.new as AppNotification
        if (n.desktop) showDesktopNotification(n.title, n.body, () => navigate(n.link ?? '/notifications'))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, () => {
        qc.invalidateQueries({ queryKey: ['notifications'] })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [uid, qc, navigate])
}

export async function markRead(id: string) {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
}

export async function markAllRead(uid: string) {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null)
}

export function usePreferences() {
  const { session } = useAuth()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['notif-prefs', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_preferences').select('*').eq('user_id', uid!)
      if (error) throw error
      const map = new Map<NotifType, Channels>()
      for (const t of NOTIF_TYPES) map.set(t.type, defaultChannels(t.type))
      for (const row of data) map.set(row.type as NotifType, { in_app: row.in_app, desktop: row.desktop, email: row.email, push: row.push })
      return map
    },
  })
}
