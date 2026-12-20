import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { markAllRead, markRead, useNotifications } from '../../hooks/useNotifications'
import { useAuth } from '../../features/auth/AuthProvider'
import { timeAgo } from '../../lib/dates'
import { useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'

export default function NotificationBell() {
  const { session } = useAuth()
  const { data: items = [] } = useNotifications()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const unread = items.filter((n) => !n.read_at).length
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] })

  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} aria-label={`Notifications (${unread} non lues)`}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white">
        <Bell size={18} />
        {unread > 0 && (
          <span data-testid="unread-count" className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Centre de notifications"
          className="absolute right-0 top-10 z-50 w-96 max-w-[92vw] rounded-2xl border border-slate-200 bg-white shadow-[var(--shadow-pop)] md:left-0 md:right-auto dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h2 className="font-medium">Notifications</h2>
            <button className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
              onClick={async () => { await markAllRead(session!.user.id); refresh() }}>Tout marquer comme lu</button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-400">Rien pour l'instant.</li>}
            {items.slice(0, 20).map((n) => (
              <li key={n.id}>
                <button onClick={async () => { await markRead(n.id); refresh(); setOpen(false); navigate(n.link ?? '/notifications') }}
                  className={'flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/50 ' + (n.read_at ? 'opacity-60' : '')}>
                  <span className={'mt-1.5 h-2 w-2 shrink-0 rounded-full ' + (n.read_at ? 'bg-transparent' : 'bg-indigo-600')} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{n.title}</span>
                    {n.body && <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{n.body}</span>}
                    <span className="text-xs text-slate-400">{timeAgo(n.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex justify-between px-4 py-2 text-sm">
            <button className="text-indigo-600 hover:underline dark:text-indigo-400" onClick={() => { setOpen(false); navigate('/notifications') }}>Tout voir</button>
            <button className="text-indigo-600 hover:underline dark:text-indigo-400" onClick={() => { setOpen(false); navigate('/notifications/preferences') }}>Préférences</button>
          </div>
        </div>
      )}
    </div>
  )
}
