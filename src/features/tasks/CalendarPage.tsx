import { useMemo, useState } from 'react'
import type { Profile, Task } from '../../lib/types'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import CalendarView from './CalendarView'
import TaskDialog from './TaskDialog'

export default function CalendarPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: tasks = [] } = useTasks()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: members } = useMembers(info.workspace.id)
  const [open, setOpen] = useState<Task | null>(null)
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Calendrier</h1>
      <CalendarView tasks={tasks} projects={projects} onOpen={setOpen} />
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
