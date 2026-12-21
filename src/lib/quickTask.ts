import { supabase } from './supabase'
import { fromInputValue } from './dates'

export type DuePreset = 'today' | 'tomorrow' | 'friday' | 'week'
export const DUE_PRESETS: { id: DuePreset; label: string }[] = [
  { id: 'today', label: 'Aujourd’hui' }, { id: 'tomorrow', label: 'Demain' }, { id: 'friday', label: 'Vendredi' }, { id: 'week', label: 'Dans 1 semaine' },
]
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Jour (AAAA-MM-JJ, heure locale) correspondant à un raccourci de deadline. « Vendredi » = le prochain vendredi, jamais aujourd'hui. */
export function presetDay(p: DuePreset, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (p === 'tomorrow') d.setDate(d.getDate() + 1)
  else if (p === 'week') d.setDate(d.getDate() + 7)
  else if (p === 'friday') d.setDate(d.getDate() + (((5 - d.getDay() + 7) % 7) || 7))
  return ymd(d)
}
/** Valeur pour un champ datetime-local : le jour choisi à 18 h. */
export const evening = (day: string) => `${day}T18:00`

export async function createTask(a: { project: string; title: string; due: string; start?: string; assignees: string[]; uid: string }): Promise<{ error: string | null; id?: string }> {
  const { data, error } = await supabase.from('tasks').insert({
    project_id: a.project, title: a.title.trim(), due_at: a.due ? fromInputValue(a.due) : null,
    start_date: a.start || null, created_by: a.uid,
  }).select('id').single()
  if (error) return { error: error.message }
  if (a.assignees.length) {
    const r = await supabase.from('task_assignees').insert(a.assignees.map((user_id) => ({ task_id: data.id, user_id })))
    if (r.error) return { error: r.error.message, id: data.id }
  }
  return { error: null, id: data.id }
}
