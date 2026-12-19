import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { NOTIF_TYPES, defaultChannels, type Channels, type NotifType } from '../../lib/notificationTypes'
import { usePreferences } from '../../hooks/useNotifications'
import { askPermission, canNotify } from '../../lib/desktopNotify'
import { useAuth } from '../auth/AuthProvider'
import { ghostBtn } from '../../lib/ui'
import { currentSubscription, disablePush, enablePush, pushSupported } from '../../lib/push'

const CHANNELS: { key: keyof Channels; label: string }[] = [
  { key: 'in_app', label: 'Dans l’appli' },
  { key: 'desktop', label: 'Bureau' },
  { key: 'email', label: 'Email' },
  { key: 'push', label: 'Téléphone' },
]

export default function PreferencesPage() {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: prefs } = usePreferences()
  const [taps, setTaps] = useState(0)
  const [testMsg, setTestMsg] = useState<string | null>(null)
  const [perm, setPerm] = useState(canNotify() ? Notification.permission : 'denied')

  const [pushOn, setPushOn] = useState(false)
  const [pushMsg, setPushMsg] = useState<string | null>(null)
  useEffect(() => { currentSubscription().then((s) => setPushOn(!!s)) }, [])

  async function togglePush() {
    setPushMsg(null)
    if (pushOn) { await disablePush(); setPushOn(false); return }
    const r = await enablePush(uid)
    if (r.ok) setPushOn(true); else setPushMsg(r.reason)
  }

  async function toggle(type: NotifType, key: keyof Channels, value: boolean) {
    const current = prefs?.get(type) ?? defaultChannels(type)
    await supabase.from('notification_preferences').upsert({ user_id: uid, type, ...current, [key]: value })
    qc.invalidateQueries({ queryKey: ['notif-prefs'] })
  }

  async function sendTest() {
    setTestMsg(null)
    const { error } = await supabase.rpc('send_test_notification')
    setTestMsg(error ? error.message : 'Notification de test envoyée ✓')
  }

  return (
    <div className="max-w-3xl">
      {/* Bouton caché : clique 5 fois sur le titre pour afficher « Envoyer une notification test » */}
      <h1 className="text-2xl font-semibold" onClick={() => setTaps((t) => t + 1)}>Préférences de notifications</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choisis, pour chaque type d'événement, par quels canaux tu veux être prévenu.</p>

      {canNotify() && !window.desktop && perm !== 'granted' && (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950">
          <span>Les notifications système ne sont pas encore autorisées sur ce navigateur.</span>
          <button className={ghostBtn} onClick={async () => setPerm(await askPermission())}>Autoriser</button>
        </div>
      )}

      {pushSupported() && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 text-sm shadow-sm dark:bg-slate-800">
          <span className="flex-1">
            <b>Notifications push sur cet appareil</b>
            <span className="block text-xs text-slate-400">
              {pushOn ? 'Activées : tu seras prévenu même quand l’appli est fermée.' : 'Désactivées sur ce navigateur / téléphone. Sur iPhone : ajoute d’abord l’appli à l’écran d’accueil.'}
            </span>
            {pushMsg && <span role="alert" className="block text-xs text-red-600">{pushMsg}</span>}
          </span>
          <button className={ghostBtn} onClick={togglePush}>{pushOn ? 'Désactiver' : 'Activer'}</button>
        </div>
      )}

      <div className="mt-5 overflow-x-auto rounded-xl bg-white shadow-sm dark:bg-slate-800">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
            <tr><th className="px-3 py-2 text-left font-medium">Type</th>
              {CHANNELS.map((c) => <th key={c.key} className="px-3 py-2 text-center font-medium">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {NOTIF_TYPES.map((t) => {
              const ch = prefs?.get(t.type) ?? defaultChannels(t.type)
              return (
                <tr key={t.type} className="border-b border-slate-100 last:border-0 dark:border-slate-700">
                  <td className="px-3 py-2"><span className="font-medium">{t.label}</span>
                    {t.hint && <span className="block text-xs text-slate-400">{t.hint}</span>}</td>
                  {CHANNELS.map((c) => (
                    <td key={c.key} className="px-3 py-2 text-center">
                      <input type="checkbox" checked={ch[c.key]} aria-label={`${t.label} — ${c.label}`}
                        onChange={(e) => toggle(t.type, c.key, e.target.checked)} />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {taps >= 5 && (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-4 dark:border-slate-600">
          <p className="mb-2 text-sm text-slate-500">Outil de diagnostic : envoie une notification sur tous les canaux.</p>
          <button className={ghostBtn} onClick={sendTest}>Envoyer une notification test</button>
          {testMsg && <p className="mt-2 text-sm">{testMsg}</p>}
        </div>
      )}
    </div>
  )
}
