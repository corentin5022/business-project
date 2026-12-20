// Absences (examens, stage, vacances…) : chacun indique quand il est peu disponible.
export type AbsenceReason = 'absence' | 'examens' | 'stage' | 'vacances'
export type Absence = {
  id: string
  workspace_id: string
  user_id: string
  starts_on: string // AAAA-MM-JJ
  ends_on: string
  reason: AbsenceReason
  note: string
  created_at: string
}

export const REASON_LABELS: Record<AbsenceReason, string> = { absence: 'Absence', examens: 'Examens', stage: 'Stage', vacances: 'Vacances' }
export const REASONS = Object.keys(REASON_LABELS) as AbsenceReason[]

const TZ = 'Europe/Paris'
export const dayKey = (d: Date | string | number) => new Date(d).toLocaleDateString('sv-SE', { timeZone: TZ })

export const isAbsentOn = (list: Absence[], userId: string, day: string) =>
  list.some((a) => a.user_id === userId && a.starts_on <= day && day <= a.ends_on)

/** Absences qui ne sont pas encore terminées (triées par début). */
export const upcomingAbsences = (list: Absence[], today: string) =>
  list.filter((a) => a.ends_on >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on))

/** Personnes absentes un jour donné, avec le motif. */
export function absentOn(list: Absence[], day: string): Map<string, Absence> {
  const m = new Map<string, Absence>()
  for (const a of list) if (a.starts_on <= day && day <= a.ends_on && !m.has(a.user_id)) m.set(a.user_id, a)
  return m
}

const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
export const rangeLabel = (a: Pick<Absence, 'starts_on' | 'ends_on'>) =>
  a.starts_on === a.ends_on ? fmt(a.starts_on) : `${fmt(a.starts_on)} → ${fmt(a.ends_on)}`

/** Jour suivant la fin d'une absence (FullCalendar exclut le dernier jour d'un événement « toute la journée »). */
export function nextDay(d: string): string {
  const x = new Date(d + 'T12:00:00Z')
  x.setUTCDate(x.getUTCDate() + 1)
  return x.toISOString().slice(0, 10)
}
