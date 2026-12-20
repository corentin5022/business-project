import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import type { CalendarEventRow, Project } from '../../lib/types'
import Modal from '../../components/ui/Modal'

export const PROJECT_START = '2027-01-04'
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
const toIso = (day: string, time: string) => new Date(`${day}T${time || '00:00'}`).toISOString()

// Créer / modifier / supprimer un événement important, en quelques secondes.
export default function EventDialog({ workspaceId, uid, isAdmin, projects, event, defaultDay, onClose }: {
  workspaceId: string; uid: string; isAdmin: boolean; projects: Project[]
  event?: CalendarEventRow | null; defaultDay?: string; onClose: () => void
}) {
  const qc = useQueryClient()
  const editable = !event || event.created_by === uid || isAdmin
  const [title, setTitle] = useState(event?.title ?? '')
  const [allDay, setAllDay] = useState(event?.all_day ?? !defaultDay?.includes('T'))
  const [day, setDay] = useState(event ? dayOf(event.starts_at) : (defaultDay?.slice(0, 10) || (new Date().toLocaleDateString('sv-SE') < PROJECT_START ? PROJECT_START : new Date().toLocaleDateString('sv-SE'))))
  const [start, setStart] = useState(event && !event.all_day ? timeOf(event.starts_at) : defaultDay?.includes('T') ? defaultDay.slice(11, 16) : '09:00')
  const [end, setEnd] = useState(event?.ends_at && !event.all_day ? timeOf(event.ends_at) : '')
  const [projectId, setProjectId] = useState(event?.project_id ?? '')
  const [note, setNote] = useState(event?.note ?? '')
  const [milestone, setMilestone] = useState(event?.is_milestone ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    if (!allDay && end && end < start) return setError('L’heure de fin est avant le début.')
    setBusy(true); setError(null)
    const row = {
      title: title.trim(), note: note.trim(), all_day: allDay, is_milestone: milestone, project_id: projectId || null,
      starts_at: toIso(day, allDay ? '00:00' : start),
      ends_at: allDay || !end ? null : toIso(day, end),
    }
    const { error: err } = event
      ? await supabase.from('calendar_events').update(row).eq('id', event.id)
      : await supabase.from('calendar_events').insert({ ...row, workspace_id: workspaceId, created_by: uid })
    setBusy(false)
    if (err) return setError(frenchError(err.message))
    await qc.invalidateQueries({ queryKey: ['calendar-events'] })
    onClose()
  }
  async function remove() {
    if (!event || !window.confirm('Supprimer cet événement ?')) return
    setBusy(true)
    const { error: err } = await supabase.from('calendar_events').delete().eq('id', event.id)
    setBusy(false)
    if (err) return setError(frenchError(err.message))
    await qc.invalidateQueries({ queryKey: ['calendar-events'] })
    onClose()
  }

  return (
    <Modal title={event ? (editable ? 'Modifier l’événement' : 'Événement') : 'Nouvel événement important'} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <input className={inputCls} placeholder="Titre (ex. Soutenance, Rendu du budget…)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus required disabled={!editable} aria-label="Titre" />
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Jour<input type="date" className={inputCls + ' mt-1'} value={day} onChange={(e) => setDay(e.target.value)} required disabled={!editable} /></label>
          {!allDay && <label className="text-sm">De<input type="time" className={inputCls + ' mt-1'} value={start} onChange={(e) => setStart(e.target.value)} required disabled={!editable} /></label>}
          {!allDay && <label className="text-sm">à (facultatif)<input type="time" className={inputCls + ' mt-1'} value={end} onChange={(e) => setEnd(e.target.value)} disabled={!editable} /></label>}
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} disabled={!editable} /> Toute la journée</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={milestone} onChange={(e) => setMilestone(e.target.checked)} disabled={!editable} /> ◆ Jalon : l’afficher aussi sur le Gantt</label>
        {projects.length > 0 && (
          <label className="text-sm">Projet (facultatif)
            <select className={inputCls + ' mt-1'} value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={!editable}>
              <option value="">Aucun — pour tout le groupe</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <textarea className={inputCls} rows={3} placeholder="Détails (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} disabled={!editable} aria-label="Détails" />
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {editable && <button className={primaryBtn} type="submit" disabled={busy || !title.trim()}>{event ? 'Enregistrer' : 'Créer'}</button>}
          {event && editable && <button type="button" className={ghostBtn + ' !text-red-600'} onClick={remove} disabled={busy}>Supprimer</button>}
          <button type="button" className={ghostBtn} onClick={onClose}>{editable ? 'Annuler' : 'Fermer'}</button>
        </div>
      </form>
    </Modal>
  )
}
