import { useMemo, useState } from 'react'
import type { Profile, Task } from '../../lib/types'
import { useDependencies, useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import TaskDialog from '../tasks/TaskDialog'
import GanttPanel from './GanttPanel'

// Vue globale : tous les projets sur la même frise.
export default function GanttPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: tasks = [] } = useTasks()
  const { data: deps = [] } = useDependencies()
  const { data: members } = useMembers(info.workspace.id)
  const [open, setOpen] = useState<Task | null>(null)
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Gantt — tous les projets</h1>
      <GanttPanel projects={projects} tasks={tasks} deps={deps} people={people} onOpenTask={setOpen} />
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
