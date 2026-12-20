import { useMemo, useState } from 'react'
import type { Profile, Task } from '../../lib/types'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { CalendarClock, MapPin, X } from 'lucide-react'
import CalendarView, { SCHEDULE_COLOR } from './CalendarView'
import { useSchedule } from '../../hooks/useSchedule'
import { slotDayLabel, slotTime, type ScheduleEvent } from '../../lib/schedule'
import TaskDialog from './TaskDialog'

export default function CalendarPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: tasks = [] } = useTasks()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: members } = useMembers(info.workspace.id)
  const [open, setOpen] = useState<Task | null>(null)
  const { data: sched } = useSchedule()
  const [slot, setSlot] = useState<ScheduleEvent | null>(null)
  const [showSched, setShowSched] = useState(() => localStorage.getItem('bp-show-schedule') !== '0')
  const toggle = (v: boolean) => { setShowSched(v); localStorage.setItem('bp-show-schedule', v ? '1' : '0'); if (!v) setSlot(null) }
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">Calendrier</h1>
        {sched?.configured && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={showSched} onChange={(e) => toggle(e.target.checked)} />
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SCHEDULE_COLOR }} />
            {sched.label || 'Emploi du temps'}
          </label>
        )}
      </div>
      {sched?.error && showSched && <p role="alert" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Emploi du temps indisponible : {sched.error}</p>}
      {slot && (
        <div className="card mb-3 flex items-start gap-3 p-4" role="status">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: SCHEDULE_COLOR }}><CalendarClock size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{slot.title}</p>
            <p className="text-sm capitalize text-slate-500 dark:text-slate-400">
              {slotDayLabel(slot.start)}{!slot.allDay && <> · {slotTime(slot.start)}{slot.end ? ' – ' + slotTime(slot.end) : ''}</>}
            </p>
            {slot.location && <p className="mt-1 flex items-center gap-1 text-sm"><MapPin size={14} /> {slot.location}</p>}
            {slot.description && <p className="mt-1 text-xs text-slate-400">{slot.description}</p>}
          </div>
          <button onClick={() => setSlot(null)} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={16} /></button>
        </div>
      )}
      <CalendarView tasks={tasks} projects={projects} onOpen={setOpen} schedule={showSched ? sched?.events : []} onOpenSlot={setSlot} />
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
