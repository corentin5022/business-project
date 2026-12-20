import type { Task } from './types'

const TZ = 'Europe/Paris'

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

export function formatDate(d: string | null): string {
  if (!d) return '—'
  // d est "AAAA-MM-JJ" : on évite les décalages de fuseau en le lisant à midi
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(new Date(d + 'T12:00:00'))
}

const pad = (n: number) => String(n).padStart(2, '0')

// ISO -> valeur pour <input type="datetime-local"> (heure de l'appareil)
export function toInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromInputValue(v: string): string | null {
  return v ? new Date(v).toISOString() : null
}

export const isOverdue = (t: Pick<Task, 'due_at' | 'status'>) =>
  !!t.due_at && t.status !== 'done' && new Date(t.due_at).getTime() < Date.now()

export function timeAgo(iso: string): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return "à l'instant"
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  return rtf.format(Math.round(diff / 86400), 'day')
}

const dkey = (d: Date | string | number) => new Date(d).toLocaleDateString('sv-SE', { timeZone: TZ })
const hour = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

// Échéance courte et humaine : « Auj. 10:31 », « Demain », « Lun. 22 déc. », « 3 janv. 2027 »
export function formatDue(iso: string | null): string {
  if (!iso) return 'Sans date'
  const now = Date.now()
  const k = dkey(iso), today = dkey(now)
  if (k === today) return `Auj. ${hour(iso)}`
  if (k === dkey(now + 864e5)) return `Demain ${hour(iso)}`
  if (k === dkey(now - 864e5)) return `Hier ${hour(iso)}`
  const d = new Date(iso)
  const diff = (d.getTime() - now) / 864e5
  if (diff > 0 && diff < 7)
    return new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(d)
  const sameYear = new Date(now).getFullYear() === d.getFullYear()
  return new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(d)
}

// Combien de jours entiers entre aujourd'hui et la date (négatif = passé)
export function daysFromToday(iso: string | null): number | null {
  if (!iso) return null
  const a = new Date(dkey(iso) + 'T12:00:00').getTime(), b = new Date(dkey(Date.now()) + 'T12:00:00').getTime()
  return Math.round((a - b) / 864e5)
}
