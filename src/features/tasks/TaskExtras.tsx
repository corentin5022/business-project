import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { tryWrite } from '../../lib/write'
import { formatDateTime, fromInputValue } from '../../lib/dates'
import { ghostBtn, inputCls } from '../../lib/ui'
import { useMyReminders } from '../../hooks/useExtras'
import { inOneHour, toLocalInput, tomorrowAtNine } from '../../lib/reminders'
import { useAuth } from '../auth/AuthProvider'
import type { Profile, Task } from '../../lib/types'

// « Je suis bloqué(e) » : prévient l'équipe, la tâche apparaît sur l'accueil.
export function BlockedSection({ task, people, refresh, sec }: { task: Task; people: Map<string, Profile>; refresh: () => Promise<unknown>; sec: string }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function call(r: string) {
    setBusy(true); setError(null)
    const { error: err } = await supabase.rpc('set_task_blocked', { p_task: task.id, p_reason: r })
    setBusy(false)
    if (err) return setError(frenchError(err.message))
    setReason(''); await refresh()
  }
  const who = task.blocked_by ? people.get(task.blocked_by)?.first_name : null
  if (task.status === 'done') return null
  return (
    <section className={sec}>
      <h3 className="mb-1 font-medium">Blocage</h3>
      {task.blocked_reason ? (
        <div className="rounded-lg bg-red-50 p-2 dark:bg-red-950/60">
          <p className="font-medium text-red-700 dark:text-red-300">🚧 {task.blocked_reason}</p>
          <p className="text-xs text-slate-500">{who ?? 'Quelqu’un'} · {formatDateTime(task.blocked_at)}</p>
          <button className={ghostBtn + ' mt-2'} disabled={busy} onClick={() => call('')}>C’est débloqué</button>
        </div>
      ) : (
        <form className="flex flex-col gap-1" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) call(reason) }}>
          <input className={inputCls} maxLength={300} placeholder="Qu’est-ce qui t’empêche d’avancer ?" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Raison du blocage" />
          <button className={ghostBtn + ' self-end'} disabled={busy || !reason.trim()}>🚧 Je suis bloqué(e)</button>
          <p className="text-xs text-slate-400">L’équipe est prévenue et la tâche apparaît sur l’accueil.</p>
        </form>
      )}
      {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
    </section>
  )
}

// « Rappelle-moi » : une notification rien que pour moi.
export function ReminderSection({ task, workspaceId, sec }: { task: Task; workspaceId: string | undefined; sec: string }) {
  const { session } = useAuth()
  const qc = useQueryClient()
  const { data: all = [] } = useMyReminders()
  const link = `/projets/${task.project_id}?tache=${task.id}`
  const mine = all.filter((r) => r.link === link)
  const [when, setWhen] = useState('')
  const [error, setError] = useState<string | null>(null)
  async function add(iso: string) {
    if (!workspaceId) return
    setError(null)
    const { error: err } = await supabase.from('reminders').insert({ user_id: session!.user.id, workspace_id: workspaceId, title: task.title, link, remind_at: iso })
    if (err) return setError(frenchError(err.message))
    setWhen(''); qc.invalidateQueries({ queryKey: ['reminders'] })
  }
  return (
    <section className={sec}>
      <h3 className="mb-1 font-medium">Me rappeler</h3>
      {mine.map((r) => (
        <div key={r.id} className="flex items-center gap-2 py-0.5">
          <span>⏰ {formatDateTime(r.remind_at)}</span>
          <button className="ml-auto text-slate-400 hover:text-red-600" aria-label="Annuler ce rappel"
            onClick={async () => { await tryWrite(supabase.from('reminders').delete().eq('id', r.id)); qc.invalidateQueries({ queryKey: ['reminders'] }) }}>✕</button>
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        <button type="button" className={ghostBtn + ' !px-2 !py-1 text-xs'} onClick={() => add(inOneHour().toISOString())}>Dans 1 h</button>
        <button type="button" className={ghostBtn + ' !px-2 !py-1 text-xs'} onClick={() => add(tomorrowAtNine().toISOString())}>Demain 9 h</button>
      </div>
      <form className="mt-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); const iso = fromInputValue(when); if (iso) add(iso) }}>
        <input type="datetime-local" className={inputCls} value={when} min={toLocalInput(new Date())} onChange={(e) => setWhen(e.target.value)} aria-label="Date du rappel" />
        <button className={ghostBtn} disabled={!when}>OK</button>
      </form>
      {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
      <p className="mt-1 text-xs text-slate-400">Tu recevras une notification, rien que pour toi.</p>
    </section>
  )
}
