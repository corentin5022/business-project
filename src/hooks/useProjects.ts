import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Comment, Dependency, HistoryEntry, Profile, Project, Subtask, Task } from '../lib/types'

const TASK_SELECT = '*, task_assignees(user_id, done_at, done_note, created_at, assigned_by), subtasks(id, done)'

const active = (list: Project[]) => list.filter((p) => !p.archived_at)

// Par défaut les projets archivés sont cachés ; « all » les garde (fichiers, notes, recherche…).
export function useProjects(workspaceId: string, opts: { all?: boolean } = {}) {
  return useQuery({
    queryKey: ['projects', workspaceId],
    select: opts.all ? undefined : active,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects').select('*').eq('workspace_id', workspaceId).order('created_at')
      if (error) throw error
      return data as Project[]
    },
  })
}

// projectId absent = toutes les tâches de l'espace (utile pour "Mes tâches")
export function useTasks(projectId?: string) {
  return useQuery({
    queryKey: ['tasks', projectId ?? 'all'],
    queryFn: async () => {
      // toutes les tâches = sans celles des projets archivés
      let q = supabase.from('tasks').select(projectId ? TASK_SELECT : TASK_SELECT + ', projects!inner(archived_at)').order('due_at', { ascending: true, nullsFirst: false })
      q = projectId ? q.eq('project_id', projectId) : q.is('projects.archived_at', null)
      const { data, error } = await q
      if (error) throw error
      return data as unknown as Task[]
    },
  })
}

export function useTask(taskId: string | null) {
  return useQuery({
    queryKey: ['task', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select(TASK_SELECT).eq('id', taskId!).single()
      if (error) throw error
      return data as Task
    },
  })
}

export function useDependencies() {
  return useQuery({
    queryKey: ['deps'],
    queryFn: async () => {
      const { data, error } = await supabase.from('task_dependencies').select('task_id, depends_on_task_id')
      if (error) throw error
      return data as Dependency[]
    },
  })
}

export function useSubtasks(taskId: string | null) {
  return useQuery({
    queryKey: ['subtasks', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase.from('subtasks').select('*').eq('task_id', taskId!).order('created_at')
      if (error) throw error
      return data as Subtask[]
    },
  })
}

export function useComments(taskId: string | null) {
  return useQuery({
    queryKey: ['comments', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase.from('task_comments').select('*').eq('task_id', taskId!).order('created_at')
      if (error) throw error
      return data as Comment[]
    },
  })
}

export function useDeadlineHistory(taskId: string | null) {
  return useQuery({
    queryKey: ['history', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('task_deadline_history').select('*').eq('task_id', taskId!).order('changed_at', { ascending: false })
      if (error) throw error
      return data as HistoryEntry[]
    },
  })
}

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: ['project-members', projectId],
    queryFn: async () => {
      const { data: pm, error } = await supabase.from('project_members').select('user_id').eq('project_id', projectId)
      if (error) throw error
      if (!pm.length) return [] as Profile[]
      const { data, error: e2 } = await supabase.from('profiles').select('*').in('id', pm.map((m) => m.user_id))
      if (e2) throw e2
      return data as Profile[]
    },
  })
}
