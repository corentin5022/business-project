import { useEffect, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import frLocale from '@fullcalendar/core/locales/fr'
import type { CalendarEventRow, Project, Task } from '../../lib/types'
import { isOverdue } from '../../lib/dates'
import type { ScheduleEvent } from '../../lib/schedule'
import { REASON_LABELS, nextDay, type Absence } from '../../lib/absences'

// Calendrier mois / semaine : chaque tâche apparaît à sa deadline (rouge si en retard).
export const SCHEDULE_COLOR = '#0d9488'
export const EVENT_COLOR = '#d97706'
export const ABSENCE_COLOR = '#94a3b8'
const START = '2027-01-04' // le Business Project commence ce jour-là : rien avant

export default function CalendarView({ tasks, projects, onOpen, schedule = [], onOpenSlot, important = [], onOpenEvent, onPickDay, absences = [], names }: {
  tasks: Task[]
  projects: Project[]
  onOpen: (task: Task) => void
  schedule?: ScheduleEvent[]
  onOpenSlot?: (slot: ScheduleEvent) => void
  important?: CalendarEventRow[]
  onOpenEvent?: (e: CalendarEventRow) => void
  onPickDay?: (dateStr: string) => void
  absences?: Absence[]
  names?: Map<string, string>
}) {
  const [narrow, setNarrow] = useState(() => window.innerWidth < 640)
  useEffect(() => { const on = () => setNarrow(window.innerWidth < 640); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  const events = tasks.filter((t) => t.due_at).map((t) => {
    const color = isOverdue(t) ? '#dc2626' : t.status === 'done' ? '#94a3b8' : projects.find((p) => p.id === t.project_id)?.color ?? '#6366f1'
    return { id: t.id, title: t.title, start: t.due_at!, backgroundColor: color, borderColor: color }
  })
  const slots = schedule.map((s) => ({ id: 'slot:' + s.id, title: s.title, start: s.start, end: s.end ?? undefined, allDay: s.allDay, backgroundColor: SCHEDULE_COLOR, borderColor: SCHEDULE_COLOR, extendedProps: { slot: true } }))
  const marks = important.map((e) => ({ id: 'ev:' + e.id, title: (e.is_milestone ? '◆ ' : '★ ') + e.title, start: e.starts_at, end: e.ends_at ?? undefined, allDay: e.all_day, backgroundColor: EVENT_COLOR, borderColor: EVENT_COLOR, extendedProps: { mark: true } }))
  const away = absences.map((a) => ({ id: 'abs:' + a.id, title: `🌴 ${names?.get(a.user_id) ?? 'Quelqu’un'} · ${REASON_LABELS[a.reason].toLowerCase()}`, start: a.starts_on, end: nextDay(a.ends_on), allDay: true, backgroundColor: ABSENCE_COLOR, borderColor: ABSENCE_COLOR, extendedProps: { absence: true } }))
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
  return (
    <div className="rounded-2xl bg-white p-4 text-sm shadow-sm dark:bg-slate-800 [&_.fc]:text-slate-900 dark:[&_.fc]:text-slate-100">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        locales={[frLocale]}
        locale="fr"
        timeZone="local"
        firstDay={1}
        height="auto"
        initialView="dayGridMonth"
        initialDate={today < START ? START : today}
        validRange={{ start: START }}
        dateClick={(info) => onPickDay?.(info.dateStr)}
        headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek' }}
        events={[...marks, ...away, ...slots, ...events]}
        dayMaxEvents={narrow ? 2 : 4}
        displayEventTime={!narrow}
        moreLinkText={(n) => `+${n}`}
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        eventClick={(info) => {
          if (info.event.extendedProps.absence) return
          if (info.event.extendedProps.mark) {
            const m = important.find((x) => 'ev:' + x.id === info.event.id)
            if (m) onOpenEvent?.(m)
            return
          }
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
