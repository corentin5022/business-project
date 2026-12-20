import type { Task } from './types'
import { dayKey } from './absences'

export type Report = {
  total: number
  done: number
  open: number
  overdue: number
  blocked: number
  pctDone: number
  /** terminées à temps / terminées avec une deadline */
  onTime: number
  doneWithDue: number
  onTimePct: number | null
  /** semaine (lundi) où l'équipe a terminé le plus de tâches */
  bestWeek: { start: string; count: number } | null
  /** nombre de semaines où au moins une tâche a été terminée */
  activeWeeks: number
}

const mondayOf = (day: string) => {
  const d = new Date(day + 'T12:00:00Z')
  const wd = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - wd)
  return d.toISOString().slice(0, 10)
}

/** Bilan chiffré, sans noms : ce que l'équipe a fait, à temps ou non. */
export function buildReport(tasks: Task[], now: Date = new Date()): Report {
  const done = tasks.filter((t) => t.status === 'done')
  const open = tasks.filter((t) => t.status !== 'done')
  const overdue = open.filter((t) => t.due_at && new Date(t.due_at).getTime() < now.getTime()).length
  const withDue = done.filter((t) => t.due_at && t.done_at)
  const onTime = withDue.filter((t) => new Date(t.done_at!).getTime() <= new Date(t.due_at!).getTime() + 60_000).length
  const weeks = new Map<string, number>()
  for (const t of done) if (t.done_at) { const w = mondayOf(dayKey(t.done_at)); weeks.set(w, (weeks.get(w) ?? 0) + 1) }
  let best: Report['bestWeek'] = null
  for (const [start, count] of weeks) if (!best || count > best.count || (count === best.count && start < best.start)) best = { start, count }
  return {
    total: tasks.length, done: done.length, open: open.length, overdue,
    blocked: open.filter((t) => t.blocked_reason).length,
    pctDone: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
    onTime, doneWithDue: withDue.length,
    onTimePct: withDue.length ? Math.round((onTime / withDue.length) * 100) : null,
    bestWeek: best, activeWeeks: weeks.size,
  }
}
