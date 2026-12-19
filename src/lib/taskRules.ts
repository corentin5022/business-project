import type { Dependency, Status, Task } from './types'

// Tâches prérequises pas encore terminées pour une tâche donnée.
export function unfinishedPrerequisites(taskId: string, deps: Dependency[], tasks: Task[]): Task[] {
  const ids = deps.filter((d) => d.task_id === taskId).map((d) => d.depends_on_task_id)
  return tasks.filter((t) => ids.includes(t.id) && t.status !== 'done')
}

// Une tâche ne peut pas démarrer (ni avancer) tant que ses prérequis ne sont pas faits.
export function blockedMessage(newStatus: Status, blockers: Task[]): string | null {
  if (newStatus === 'todo' || blockers.length === 0) return null
  return `Impossible : termine d'abord « ${blockers.map((b) => b.title).join('», « ')} ».`
}
