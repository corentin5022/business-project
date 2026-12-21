import { supabase } from './supabase'
import { BP_DATES } from './bp'
import { TEMPLATE_PROJECT, TEMPLATE_TASKS } from './bpTemplate'

const at18 = (day: string) => `${day}T18:00:00+01:00` // janvier-février : heure d'hiver (UTC+1)

/** Crée le projet « Business Plan » avec ses tâches, sous-tâches, dépendances et deux jalons. Renvoie l'id du projet. */
export async function createBpProject(workspaceId: string, uid: string): Promise<string> {
  const { data: project, error: e1 } = await supabase.from('projects')
    .insert({ ...TEMPLATE_PROJECT, workspace_id: workspaceId, created_by: uid }).select('id').single()
  if (e1) throw e1
  const pid = project.id as string
  try {
    const { data: tasks, error: e2 } = await supabase.from('tasks').insert(
      TEMPLATE_TASKS.map((t, i) => ({
        project_id: pid, title: t.title, description: t.description ?? '', due_at: at18(t.due), priority: t.priority ?? 'medium',
        position: (i + 1) * 1024, created_by: uid,
      })),
    ).select('id, position')
    if (e2) throw e2
    const byIndex = new Map<number, string>()
    for (const t of tasks!) byIndex.set(Math.round(t.position / 1024) - 1, t.id)
    const subs = TEMPLATE_TASKS.flatMap((t, i) => t.subtasks.map((title, j) => ({ task_id: byIndex.get(i)!, title, position: (j + 1) * 1024 })))
    const { error: e3 } = await supabase.from('subtasks').insert(subs)
    if (e3) throw e3
    const deps = TEMPLATE_TASKS.flatMap((t, i) => (t.after ?? []).map((j) => ({ task_id: byIndex.get(i)!, depends_on_task_id: byIndex.get(j)! })))
    if (deps.length) {
      const { error: e4 } = await supabase.from('task_dependencies').insert(deps)
      if (e4) throw e4
    }
    const { error: e5 } = await supabase.from('calendar_events').insert([
      { workspace_id: workspaceId, project_id: pid, title: 'Rendu écrit du dossier', note: 'Dossier de 32 pages maximum.', starts_at: `${BP_DATES.written}T00:00:00+01:00`, all_day: true, is_milestone: true, created_by: uid },
      { workspace_id: workspaceId, project_id: pid, title: 'Soutenance orale', note: '20 minutes de présentation, puis questions du jury.', starts_at: `${BP_DATES.defense}T00:00:00+01:00`, all_day: true, is_milestone: true, created_by: uid },
    ])
    if (e5) throw e5
  } catch (err) {
    await supabase.from('projects').delete().eq('id', pid) // on ne laisse pas un projet à moitié rempli
    throw err
  }
  return pid
}
