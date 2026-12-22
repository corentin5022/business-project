// Formulaire d'une tâche quand plusieurs personnes la modifient en même temps :
// on n'envoie que ce que J'AI changé, et les champs que je n'ai pas touchés suivent ce que font les autres.
import { fromInputValue, toInputValue } from './dates'
import type { Priority, Status, Task } from './types'

export type TaskFields = {
  title: string
  description: string
  start: string
  due: string
  priority: Priority
  status: Status
  repeat: string
  assignees: string[]
}
type Simple = Exclude<keyof TaskFields, 'assignees'>
const SIMPLE: Simple[] = ['title', 'description', 'start', 'due', 'priority', 'status', 'repeat']

export const FIELD_LABELS: Record<keyof TaskFields, string> = {
  title: 'le titre', description: 'la description', start: 'le début', due: 'la deadline',
  priority: 'la priorité', status: 'le statut', repeat: 'la répétition', assignees: 'les responsables',
}

export function fieldsFromTask(task: Task | undefined): TaskFields {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    start: task?.start_date ?? '',
    due: toInputValue(task?.due_at ?? null),
    priority: task?.priority ?? 'medium',
    status: task?.status ?? 'todo',
    repeat: task?.repeat_every ?? '',
    assignees: (task?.task_assignees.map((a) => a.user_id) ?? []).sort(),
  }
}

export function toRow(f: TaskFields) {
  return {
    title: f.title.trim(),
    description: f.description,
    start_date: f.start || null,
    due_at: fromInputValue(f.due),
    priority: f.priority,
    status: f.status,
    repeat_every: f.repeat && f.due ? f.repeat : null,
  }
}

// Uniquement les colonnes que j'ai modifiées depuis la dernière version connue.
export function changedColumns(base: TaskFields, current: TaskFields): Partial<ReturnType<typeof toRow>> {
  const a = toRow(base), b = toRow(current)
  return Object.fromEntries(Object.entries(b).filter(([k, v]) => a[k as keyof typeof a] !== v))
}

export function assigneeDelta(base: TaskFields, current: TaskFields) {
  return {
    add: current.assignees.filter((id) => !base.assignees.includes(id)),
    remove: base.assignees.filter((id) => !current.assignees.includes(id)),
  }
}

export function isDirty(base: TaskFields, current: TaskFields): boolean {
  const d = assigneeDelta(base, current)
  return d.add.length > 0 || d.remove.length > 0 || SIMPLE.some((k) => base[k] !== current[k])
}

// La tâche a changé ailleurs : « remote » est la nouvelle version.
// Les champs que je n'ai pas touchés prennent la valeur de l'autre ; les miens restent, et on signale le conflit.
export function rebase(base: TaskFields, current: TaskFields, remote: TaskFields): { form: TaskFields; conflicts: (keyof TaskFields)[] } {
  const form = { ...current }
  const conflicts: (keyof TaskFields)[] = []
  for (const k of SIMPLE) {
    if (current[k] === base[k]) (form as Record<Simple, string>)[k] = remote[k]
    else if (remote[k] !== base[k] && remote[k] !== current[k]) conflicts.push(k)
  }
  // Responsables : on reprend la liste à jour et on y réapplique mes ajouts et mes retraits.
  const { add, remove } = assigneeDelta(base, current)
  form.assignees = [...new Set([...remote.assignees.filter((id) => !remove.includes(id)), ...add])].sort()
  return { form, conflicts }
}
