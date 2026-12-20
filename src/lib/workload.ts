import type { Task } from './types'

export type LoadRow = { userId: string; open: number; late: number; week: number }

/**
 * Charge par personne sur toutes les tâches : « ouverte » = la tâche n'est pas terminée ET la part de cette personne n'est pas cochée.
 * late = échéance dépassée ; week = échéance dans les 7 jours qui viennent.
 */
export function teamWorkload(tasks: Task[], userIds: string[], now = new Date()): { rows: LoadRow[]; unassigned: number } {
  const t0 = now.getTime()
  const in7 = t0 + 7 * 86_400_000
  const rows = userIds.map((userId): LoadRow => {
    let open = 0, late = 0, week = 0
    for (const t of tasks) {
      if (t.status === 'done') continue
      const part = t.task_assignees.find((a) => a.user_id === userId)
      if (!part || part.done_at) continue
      open++
      if (t.due_at) {
        const d = new Date(t.due_at).getTime()
        if (d < t0) late++
        else if (d <= in7) week++
      }
    }
    return { userId, open, late, week }
  })
  rows.sort((a, b) => b.open - a.open || b.late - a.late)
  const unassigned = tasks.filter((t) => t.status !== 'done' && t.task_assignees.length === 0).length
  return { rows, unassigned }
}
