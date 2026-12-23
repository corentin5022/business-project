import { useMemo, useState } from 'react'
import type { Profile, Task } from '../../lib/types'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { CalendarClock, MapPin, Plus, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { useCalendarEvents } from '../../hooks/useCalendarEvents'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import EventDialog from './EventDialog'
import type { CalendarEventRow } from '../../lib/types'
import CalendarView, { SCHEDULE_COLOR } from './CalendarView'
import { useSchedule } from '../../hooks/useSchedule'
import { slotDayLabel, slotTime, type ScheduleEvent } from '../../lib/schedule'
import TaskDialog from './TaskDialog'
import AbsencesDialog from './AbsencesDialog'
import { useAbsences } from '../../hooks/useExtras'
import { FreshPanel, useIsNew } from '../../components/Fresh'

export default function CalendarPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: tasks = [] } = useTasks()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: members } = useMembers(info.workspace.id)
  const [open, setOpen] = useState<Task | null>(null)
  const { session } = useAuth()
  const { data: important = [] } = useCalendarEvents(info.workspace.id)
  const [evDialog, setEvDialog] = useState<{ event: CalendarEventRow | null; day?: string } | null>(null)
  const { data: sched } = useSchedule()
  const { data: absences = [] } = useAbsences(info.workspace.id)
  const [absOpen, setAbsOpen] = useState(false)
  const isFresh = useIsNew('calendrier')
  const names = useMemo(() => new Map((members ?? []).map((m) => [m.user_id, m.profiles?.first_name ?? ''])), [members])
  const [slot, setSlot] = useState<ScheduleEvent | null>(null)
  const [showSched, setShowSched] = useState(() => localStorage.getItem('bp-show-schedule') !== '0')
  const toggle = (v: boolean) => { setShowSched(v); localStorage.setItem('bp-show-schedule', v ? '1' : '0'); if (!v) setSlot(null) }
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">Calendrier</h1>
        <button className={primaryBtn} onClick={() => setEvDialog({ event: null })}><Plus size={15} /> Événement important</button>
        <button className={ghostBtn} onClick={() => setAbsOpen(true)}>🌴 Mes absences</button>
        {sched?.configured && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={showSched} onChange={(e) => toggle(e.target.checked)} />
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SCHEDULE_COLOR }} />
            {sched.label || 'Emploi du temps'}
          </label>
        )}
      </div>
      <FreshPanel title="Nouveaux événements" items={important.filter((e) => isFresh(e.created_at, e.created_by)).map((e) => ({ id: e.id, content: (
        <button type="button" className="text-left hover:underline" onClick={() => setEvDialog({ event: e })}>★ <b>{e.title}</b> · {new Date(e.starts_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</button>
      ) }))} />
      {sched?.error && showSched && <p role="alert" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Emploi du temps indisponible : {sched.error}</p>}
      {slot && (
        <div className="card mb-3 flex items-start gap-3 p-4" role="status">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: SCHEDULE_COLOR }}><CalendarClock size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{slot.title}</p>
            <p className="text-sm first-letter:uppercase text-slate-500 dark:text-slate-400">
              {slotDayLabel(slot.start)}{!slot.allDay && <> · {slotTime(slot.start)}{slot.end ? ' – ' + slotTime(slot.end) : ''}</>}
            </p>
            {slot.location && <p className="mt-1 flex items-center gap-1 text-sm"><MapPin size={14} /> {slot.location}</p>}
            {slot.description && <p className="mt-1 text-xs text-slate-400">{slot.description}</p>}
          </div>
          <button onClick={() => setSlot(null)} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={16} /></button>
        </div>
      )}
      <CalendarView tasks={tasks} projects={projects} onOpen={setOpen} schedule={showSched ? sched?.events : []} onOpenSlot={setSlot} important={important} onOpenEvent={(e) => setEvDialog({ event: e })} onPickDay={(d) => setEvDialog({ event: null, day: d })} absences={absences} names={names} />
      {absOpen && <AbsencesDialog workspaceId={info.workspace.id} uid={session!.user.id} onClose={() => setAbsOpen(false)} />}
      <p className="mt-2 text-xs text-slate-400">Astuce : clique sur un jour du calendrier pour y créer un événement important (★).</p>
      {evDialog && <EventDialog workspaceId={info.workspace.id} uid={session!.user.id} isAdmin={info.role === 'admin'} projects={projects} event={evDialog.event} defaultDay={evDialog.day} onClose={() => setEvDialog(null)} />}
      {open && <TaskDialog taskId={open.id} projectId={open.project_id} people={people} onClose={() => setOpen(null)} />}
    </div>
  )
}
