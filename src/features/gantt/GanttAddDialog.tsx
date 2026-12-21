import { useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Modal from '../../components/ui/Modal'
import AssigneePicker from '../../components/AssigneePicker'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { createTask, evening } from '../../lib/quickTask'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'
import type { Profile, Project, Task } from '../../lib/types'

export type GanttAddMode = 'part' | 'milestone'

// Ajout direct depuis le Gantt : une « partie » (une barre avec début et fin) ou un jalon (un jour précis).
export default function GanttAddDialog({ mode, projects, tasks, people, workspaceId, onClose }: {
  mode: GanttAddMode; projects: Project[]; tasks: Task[]; people: Map<string, Profile>; workspaceId: string; onClose: () => void
}) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const list = useMemo(() => [...people.values()].map((p) => ({ id: p.id, name: p.first_name })), [people])
  const [project, setProject] = useState(projects[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [assignees, setAssignees] = useState<string[]>([])
  const [after, setAfter] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isPart = mode === 'part'
  const proj = projects.find((p) => p.id === project)
  const candidates = tasks.filter((t) => t.project_id === project && t.due_at)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!title.trim()) return
    if (isPart && (!start || !end)) return setError('Choisis un début et une fin.')
    if (isPart && end < start) return setError('La fin est avant le début.')
    const pre = after ? tasks.find((t) => t.id === after) : null
    if (isPart && pre?.due_at && start < pre.due_at.slice(0, 10)) return setError(`Cette partie ne peut pas commencer avant la fin de « ${pre.title} ».`)
    if (!isPart && !end) return setError('Choisis la date du jalon.')
    setBusy(true)
    if (isPart) {
      const { error: err, id } = await createTask({ project, title, due: evening(end), start, assignees, uid })
      if (err) { setBusy(false); return setError(frenchError(err)) }
      if (after && id) {
        const r = await supabase.from('task_dependencies').insert({ task_id: id, depends_on_task_id: after })
        if (r.error) { setBusy(false); setError('Partie créée, mais le lien n’a pas pu être ajouté : ' + frenchError(r.error.message)); await qc.invalidateQueries({ queryKey: ['tasks'] }); return }
      }
      await qc.invalidateQueries({ queryKey: ['tasks'] })
      await qc.invalidateQueries({ queryKey: ['deps'] })
    } else {
      const { error: err } = await supabase.from('calendar_events').insert({
        workspace_id: workspaceId, project_id: project || null, title: title.trim(), note: note.trim(), all_day: true, is_milestone: true,
        starts_at: new Date(`${end}T00:00:00`).toISOString(), created_by: uid,
      })
      if (err) { setBusy(false); return setError(frenchError(err.message)) }
      await qc.invalidateQueries({ queryKey: ['calendar-events'] })
    }
    setBusy(false)
    onClose()
  }

  return (
    <Modal title={isPart ? 'Ajouter une partie au Gantt' : 'Ajouter un jalon'} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={save}>
        <input className={inputCls} autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre"
          placeholder={isPart ? 'Nom de la partie (ex. Étude de marché)' : 'Nom du jalon (ex. Rendu du dossier)'} />
        <label className="text-sm">Projet{!isPart && ' (facultatif)'}
          <select className={inputCls + ' mt-1'} value={project} onChange={(e) => { setProject(e.target.value); setAfter('') }}>
            {!isPart && <option value="">Tous les projets</option>}
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        {isPart ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Début<input type="date" required className={inputCls + ' mt-1'} min={proj?.start_date ?? undefined} value={start} onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value) }} /></label>
              <label className="text-sm">Fin<input type="date" required className={inputCls + ' mt-1'} min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            </div>
            <div className="text-sm"><span>Responsables (facultatif)</span><div className="mt-1"><AssigneePicker people={list} value={assignees} onChange={setAssignees} meId={uid} /></div></div>
            {candidates.length > 0 && (
              <label className="text-sm">Commence après (facultatif)
                <select className={inputCls + ' mt-1'} value={after} onChange={(e) => setAfter(e.target.value)}>
                  <option value="">— aucune —</option>
                  {candidates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select></label>
            )}
          </>
        ) : (
          <>
            <label className="text-sm">Date<input type="date" required className={inputCls + ' mt-1'} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            <input className={inputCls} maxLength={500} placeholder="Précision (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Précision" />
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ghostBtn} onClick={onClose}>Annuler</button>
          <button className={primaryBtn} disabled={busy || !title.trim()}>{isPart ? 'Ajouter la partie' : 'Ajouter le jalon'}</button>
        </div>
      </form>
    </Modal>
  )
}
