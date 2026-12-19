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
