import { supabase } from './supabase'
import { BP_DATES } from './bp'
import { TEMPLATE_PROJECT, TEMPLATE_TASKS } from './bpTemplate'

const at18 = (day: string) => `${day}T18:00:00+01:00` // janvier-février : heure d'hiver (UTC+1)

type Target = { id: string; start_date: string | null; end_date: string | null }

/**
 * Ajoute les tâches, sous-tâches, dépendances et jalons du modèle : dans le projet `into` s'il est donné,
 * sinon dans un nouveau projet « Business Plan ». Renvoie l'id du projet.
 */
export async function createBpProject(workspaceId: string, uid: string, into?: Target): Promise<string> {
  let pid = into?.id ?? ''
  if (!into) {
    const { data: project, error } = await supabase.from('projects')
      .insert({ ...TEMPLATE_PROJECT, workspace_id: workspaceId, created_by: uid }).select('id').single()
    if (error) throw error
    pid = project.id as string
  }
  const added: string[] = []
  try {
    // à la suite des tâches déjà présentes
    const { data: last, error: e0 } = await supabase.from('tasks').select('position').eq('project_id', pid).order('position', { ascending: false }).limit(1)
    if (e0) throw e0
    const base = Math.ceil(last?.[0]?.position ?? 0)
    const { data: tasks, error: e2 } = await supabase.from('tasks').insert(
      TEMPLATE_TASKS.map((t, i) => ({
        project_id: pid, title: t.title, description: t.description ?? '', due_at: at18(t.due), priority: t.priority ?? 'medium',
        position: base + (i + 1) * 1024, created_by: uid,
      })),
    ).select('id, title')
    if (e2) throw e2
    added.push(...tasks!.map((t) => t.id as string))
    const byIndex = TEMPLATE_TASKS.map((t) => tasks!.find((x) => x.title === t.title)!.id as string)
    const subs = TEMPLATE_TASKS.flatMap((t, i) => t.subtasks.map((title, j) => ({ task_id: byIndex[i], title, position: (j + 1) * 1024 })))
    const { error: e3 } = await supabase.from('subtasks').insert(subs)
    if (e3) throw e3
    const deps = TEMPLATE_TASKS.flatMap((t, i) => (t.after ?? []).map((j) => ({ task_id: byIndex[i], depends_on_task_id: byIndex[j] })))
    if (deps.length) {
      const { error: e4 } = await supabase.from('task_dependencies').insert(deps)
      if (e4) throw e4
    }
    const { data: known, error: e5 } = await supabase.from('calendar_events').select('title').eq('project_id', pid)
    if (e5) throw e5
    const milestones = [
      { title: 'Rendu écrit du dossier', note: 'Dossier de 32 pages maximum.', date: BP_DATES.written },
      { title: 'Soutenance orale', note: '20 minutes de présentation, puis questions du jury.', date: BP_DATES.defense },
    ].filter((m) => !known?.some((k) => k.title === m.title))
    if (milestones.length) {
      const { error: e6 } = await supabase.from('calendar_events').insert(milestones.map(({ date, ...m }) => (
        { ...m, workspace_id: workspaceId, project_id: pid, starts_at: `${date}T00:00:00+01:00`, all_day: true, is_milestone: true, created_by: uid })))
      if (e6) throw e6
    }
  } catch (err) {
    // on ne laisse rien à moitié rempli ; un projet qui existait déjà n'est jamais supprimé
    if (into) { if (added.length) await supabase.from('tasks').delete().in('id', added) }
    else await supabase.from('projects').delete().eq('id', pid)
    throw err
  }
  // dates du projet : complétées seulement si elles sont vides
  if (into && (!into.start_date || !into.end_date)) {
    await supabase.from('projects').update({ start_date: into.start_date ?? TEMPLATE_PROJECT.start_date, end_date: into.end_date ?? TEMPLATE_PROJECT.end_date }).eq('id', pid)
  }
  return pid
}
