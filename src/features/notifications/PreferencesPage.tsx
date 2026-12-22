import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { tryWrite } from '../../lib/write'
import { NOTIF_TYPES, defaultChannels, type Channels, type NotifType } from '../../lib/notificationTypes'
import { usePreferences } from '../../hooks/useNotifications'
import { useProfile } from '../../hooks/useData'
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
  const { data: profile } = useProfile()
  const [quietMsg, setQuietMsg] = useState<string | null>(null)
  const quietOn = profile?.quiet_start != null && profile?.quiet_end != null
  async function saveQuiet(start: number | null, end: number | null) {
    setQuietMsg(null)
    const { error } = await supabase.from('profiles').update({ quiet_start: start, quiet_end: end }).eq('id', uid)
    setQuietMsg(error ? error.message : 'Enregistré ✓')
    qc.invalidateQueries({ queryKey: ['profile', uid] })
  }
  const [testMsg, setTestMsg] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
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
    await tryWrite(supabase.from('notification_preferences').upsert({ user_id: uid, type, ...current, [key]: value }))
    qc.invalidateQueries({ queryKey: ['notif-prefs'] })
  }

  async function sendTest() {
    setTestMsg(null)
    setTesting(true)
    const { error } = await supabase.rpc('send_test_notification')
    setTestMsg(error ? error.message : 'Test envoyé ✓ Regarde la cloche, tes e-mails (et les indésirables) et ton téléphone.')
    setTimeout(() => setTesting(false), 15_000) // évite d'envoyer dix e-mails d'affilée
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold">Préférences de notifications</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choisis, pour chaque type d'événement, par quels canaux tu veux être prévenu.</p>

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 text-sm shadow-sm dark:bg-slate-800">
        <span className="flex-1">
          <b>Vérifier que ça marche</b>
          <span className="block text-xs text-slate-400">Envoie un test dans la cloche, par e-mail et sur les téléphones activés.</span>
          {testMsg && <span role="status" className="block text-xs text-emerald-700 dark:text-emerald-400">{testMsg}</span>}
        </span>
        <button className={ghostBtn} disabled={testing} onClick={sendTest}>M’envoyer un test</button>
      </div>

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

      <div className="mt-4 rounded-xl bg-white p-3 text-sm shadow-sm dark:bg-slate-800">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={quietOn} onChange={(e) => (e.target.checked ? saveQuiet(22, 7) : saveQuiet(null, null))} />
          Heures calmes
        </label>
        <p className="mt-0.5 text-xs text-slate-400">Pas d’e-mail ni de notification sur téléphone pendant cette plage (heure de Paris). Ce que tu as manqué part dès qu’elle se termine, s’il y a moins de 24 h.</p>
        {quietOn && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span>De</span>
            <select aria-label="Début des heures calmes" className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-800" value={profile!.quiet_start!} onChange={(e) => saveQuiet(Number(e.target.value), profile!.quiet_end!)}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}
            </select>
            <span>à</span>
            <select aria-label="Fin des heures calmes" className="rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-800" value={profile!.quiet_end!} onChange={(e) => saveQuiet(profile!.quiet_start!, Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}
            </select>
            {profile!.quiet_start === profile!.quiet_end && <span className="text-xs text-amber-600">Début et fin identiques : aucune plage calme.</span>}
          </div>
        )}
        {quietMsg && <p role="status" className="mt-1 text-xs text-slate-500">{quietMsg}</p>}
      </div>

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

    </div>
  )
}
