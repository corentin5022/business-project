import { useEffect, useRef } from 'react'
import Gantt, { type GanttRow, type PopupContext } from 'frappe-gantt'

export type ViewMode = 'Day' | 'Week' | 'Month'

type Handlers = {
  onDateChange: (id: string, start: Date, end: Date) => void
  onOpen: (id: string) => void
  fillPopup: (ctx: PopupContext) => void
}

// Enveloppe React autour de frappe-gantt (bibliothèque dessinant le diagramme en SVG).
export default function GanttChart({ rows, viewMode, ...handlers }: { rows: GanttRow[]; viewMode: ViewMode } & Handlers) {
  const box = useRef<HTMLDivElement>(null)
  const gantt = useRef<Gantt | null>(null)
  const lastView = useRef(viewMode)
  const latest = useRef<Handlers & { rows: GanttRow[] }>({ rows, ...handlers })
  useEffect(() => { latest.current = { rows, ...handlers } })

  useEffect(() => {
    const el = box.current!
    // On reconstruit le diagramme à chaque changement de données (la hauteur dépend du nombre de lignes)
    // en gardant la position de défilement, pour que rien ne "saute" quand un collègue modifie une tâche.
    const container = el.querySelector('.gantt-container') as HTMLElement | null
    const zoomChanged = lastView.current !== viewMode
    lastView.current = viewMode
    const keep = container && gantt.current && !zoomChanged ? { left: container.scrollLeft, top: container.scrollTop } : null
    el.innerHTML = ''
    gantt.current = null
    if (rows.length === 0) return
    gantt.current = new Gantt(el, rows.map((r) => ({ ...r })), {
      view_mode: viewMode,
      language: 'fr',
      readonly_progress: true,
      move_dependencies: false,
      today_button: true,
      lines: 'both',
      bar_height: 28,
      padding: 16,
      popup_on: 'click',
      popup: (ctx: PopupContext) => latest.current.fillPopup(ctx),
      on_date_change: (task: GanttRow, start: Date, end: Date) => latest.current.onDateChange(task.id, start, end),
      on_double_click: (task: GanttRow) => latest.current.onOpen(task.id),
    })
    if (keep) {
      const next = el.querySelector('.gantt-container') as HTMLElement | null
      const restore = () => { if (next) { next.scrollLeft = keep.left; next.scrollTop = keep.top } }
      restore()
      setTimeout(restore, 60)
    }
  }, [rows, viewMode])

  useEffect(() => () => { if (box.current) box.current.innerHTML = ''; gantt.current = null }, [])

  return (
    <>
      {rows.length === 0 && <p className="p-6 text-center text-slate-400">Aucune tâche avec une deadline à afficher.</p>}
      <div ref={box} data-testid="gantt" className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-slate-800" />
    </>
  )
}
