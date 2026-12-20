import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import frLocale from '@fullcalendar/core/locales/fr'
import type { Project, Task } from '../../lib/types'
import { isOverdue } from '../../lib/dates'
import type { ScheduleEvent } from '../../lib/schedule'

// Calendrier mois / semaine : chaque tâche apparaît à sa deadline (rouge si en retard).
export const SCHEDULE_COLOR = '#0d9488'

export default function CalendarView({ tasks, projects, onOpen, schedule = [], onOpenSlot }: {
  tasks: Task[]
  projects: Project[]
  onOpen: (task: Task) => void
  schedule?: ScheduleEvent[]
  onOpenSlot?: (slot: ScheduleEvent) => void
}) {
  const events = tasks.filter((t) => t.due_at).map((t) => {
    const color = isOverdue(t) ? '#dc2626' : t.status === 'done' ? '#94a3b8' : projects.find((p) => p.id === t.project_id)?.color ?? '#6366f1'
    return { id: t.id, title: t.title, start: t.due_at!, backgroundColor: color, borderColor: color }
  })
  const slots = schedule.map((s) => ({ id: 'slot:' + s.id, title: s.title, start: s.start, end: s.end ?? undefined, allDay: s.allDay, backgroundColor: SCHEDULE_COLOR, borderColor: SCHEDULE_COLOR, extendedProps: { slot: true } }))
  return (
    <div className="rounded-2xl bg-white p-4 text-sm shadow-sm dark:bg-slate-800 [&_.fc]:text-slate-900 dark:[&_.fc]:text-slate-100">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin]}
        locales={[frLocale]}
        locale="fr"
        timeZone="Europe/Paris"
        firstDay={1}
        height="auto"
        initialView="dayGridMonth"
        headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek' }}
        events={[...slots, ...events]}
        dayMaxEvents={4}
        eventClick={(info) => {
          if (info.event.extendedProps.slot) {
            const s = schedule.find((x) => 'slot:' + x.id === info.event.id)
            if (s) onOpenSlot?.(s)
            return
          }
          const t = tasks.find((x) => x.id === info.event.id)
          if (t) onOpen(t)
        }}
      />
    </div>
  )
}
