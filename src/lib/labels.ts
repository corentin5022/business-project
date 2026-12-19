import type { Priority, Status } from './types'

export const STATUSES: Status[] = ['todo', 'in_progress', 'in_review', 'done']
export const STATUS_LABELS: Record<Status, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  in_review: 'En validation',
  done: 'Fait',
}
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent']
export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Basse',
  medium: 'Moyenne',
  high: 'Haute',
  urgent: 'Urgente',
}
export const PRIORITY_RANK: Record<Priority, number> = { low: 0, medium: 1, high: 2, urgent: 3 }
