import type { Project, Task } from './types'
import { daysFromToday, isOverdue } from './dates'

export type Health = 'empty' | 'done' | 'ontrack' | 'risk' | 'late'

export type ProjectStats = {
  total: number; done: number; pct: number
  byStatus: Record<Task['status'], number>
  overdue: number; dueSoon: number // dueSoon = échéance dans les 3 jours, non terminée
  elapsed: number | null           // part du temps écoulée (0..1) entre début et fin du projet
  daysLeft: number | null          // jours avant le rendu final
  health: Health
  reason: string
}

// « Santé » d'un projet, comme dans un vrai outil de gestion de projet :
//  en retard   → au moins une tâche a dépassé sa deadline
//  à risque    → l'avancement est très en dessous du temps écoulé, ou une échéance proche n'est pas démarrée
//  dans les temps → sinon
export function projectStats(project: Pick<Project, 'start_date' | 'end_date'>, tasks: Task[]): ProjectStats {
  const total = tasks.length
  const byStatus = { todo: 0, in_progress: 0, in_review: 0, done: 0 } as Record<Task['status'], number>
  tasks.forEach((t) => { byStatus[t.status]++ })
  const done = byStatus.done
  const pct = total ? Math.round((done / total) * 100) : 0
  const overdue = tasks.filter(isOverdue).length
  const soon = tasks.filter((t) => t.status !== 'done' && t.due_at && (daysFromToday(t.due_at) ?? 99) >= 0 && (daysFromToday(t.due_at) ?? 99) <= 3)
  let elapsed: number | null = null
  if (project.start_date && project.end_date) {
    const s = new Date(project.start_date + 'T00:00:00').getTime(), e = new Date(project.end_date + 'T23:59:59').getTime()
    elapsed = e > s ? Math.min(1, Math.max(0, (Date.now() - s) / (e - s))) : null
  }
  const daysLeft = project.end_date ? daysFromToday(project.end_date) : null

  let health: Health = 'ontrack', reason = 'Tout avance comme prévu'
  if (total === 0) { health = 'empty'; reason = 'Aucune tâche pour l’instant' }
  else if (done === total) { health = 'done'; reason = 'Toutes les tâches sont faites' }
  else if (overdue > 0) { health = 'late'; reason = `${overdue} tâche${overdue > 1 ? 's' : ''} en retard` }
  else if (elapsed !== null && elapsed - pct / 100 > 0.25) { health = 'risk'; reason = `${Math.round(elapsed * 100)} % du temps écoulé pour ${pct} % fait` }
  else if (soon.some((t) => t.status === 'todo')) { health = 'risk'; reason = 'Une échéance proche n’est pas démarrée' }
  return { total, done, pct, byStatus, overdue, dueSoon: soon.length, elapsed, daysLeft, health, reason }
}

export const HEALTH_LABEL: Record<Health, string> = {
  empty: 'Vide', done: 'Terminé', ontrack: 'Dans les temps', risk: 'À risque', late: 'En retard',
}
