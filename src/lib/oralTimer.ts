// Minuteur de répétition d'oral : qui parle, combien de temps, et est-ce équilibré ?
export const ORAL_SECONDS = 20 * 60

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export type Share = { id: string; seconds: number; pct: number }
export function shares(times: Record<string, number>, ids: string[]): Share[] {
  const total = ids.reduce((s, id) => s + (times[id] ?? 0), 0)
  return ids.map((id) => ({ id, seconds: times[id] ?? 0, pct: total ? Math.round(((times[id] ?? 0) / total) * 100) : 0 }))
}

/** Alertes d'équilibre : trop de temps pour l'un, quasi rien pour un autre. */
export function balanceAlerts(times: Record<string, number>, ids: string[]): { id: string; kind: 'too-much' | 'too-little' }[] {
  const total = ids.reduce((s, id) => s + (times[id] ?? 0), 0)
  if (ids.length < 2 || total < 120) return []
  const fair = 1 / ids.length
  const out: { id: string; kind: 'too-much' | 'too-little' }[] = []
  for (const id of ids) {
    const p = (times[id] ?? 0) / total
    if (p > fair * 1.5) out.push({ id, kind: 'too-much' })
    else if (total >= 600 && p < fair * 0.5) out.push({ id, kind: 'too-little' })
  }
  return out
}
