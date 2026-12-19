import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { markAllRead, markRead, useNotifications } from '../../hooks/useNotifications'
import { useAuth } from '../auth/AuthProvider'
import { formatDateTime } from '../../lib/dates'
import { ghostBtn } from '../../lib/ui'

export default function NotificationsPage() {
  const { session } = useAuth()
  const { data: items = [] } = useNotifications()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] })
  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <button className={ghostBtn + ' ml-auto'} onClick={async () => { await markAllRead(session!.user.id); refresh() }}>Tout marquer comme lu</button>
        <Link to="/notifications/preferences" className={ghostBtn}>Préférences</Link>
      </div>
      <ul className="mt-5 flex flex-col gap-2">
        {items.length === 0 && <li className="text-slate-400">Aucune notification.</li>}
        {items.map((n) => (
          <li key={n.id}>
            <button onClick={async () => { await markRead(n.id); refresh(); navigate(n.link ?? '/notifications') }}
              className={'flex w-full gap-3 rounded-xl bg-white p-3 text-left shadow-sm hover:shadow dark:bg-slate-800 ' + (n.read_at ? 'opacity-60' : '')}>
              <span className={'mt-2 h-2 w-2 shrink-0 rounded-full ' + (n.read_at ? 'bg-transparent' : 'bg-indigo-600')} />
              <span><span className="block font-medium">{n.title}</span>
                {n.body && <span className="block text-sm text-slate-500 dark:text-slate-400">{n.body}</span>}
                <span className="text-xs text-slate-400">{formatDateTime(n.created_at)}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
