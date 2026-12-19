// frappe-gantt n'a pas de types officiels : on déclare le strict nécessaire.
declare module 'frappe-gantt' {
  export interface GanttRow {
    id: string
    name: string
    start: string
    end: string
    progress: number
    dependencies: string[]
    color?: string
    custom_class?: string
  }
  export interface PopupContext {
    task: GanttRow
    get_title(): HTMLElement
    get_subtitle(): HTMLElement
    set_details(html: string): void
  }
  export default class Gantt {
    constructor(element: HTMLElement, tasks: GanttRow[], options?: Record<string, unknown>)
    refresh(tasks: GanttRow[]): void
    change_view_mode(mode: string, maintainPosition?: boolean): void
    scroll_current(): void
  }
}
