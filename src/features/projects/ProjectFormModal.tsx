import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import type { Project } from '../../lib/types'
import { useAuth } from '../auth/AuthProvider'
import Modal from '../../components/ui/Modal'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b']

export default function ProjectFormModal({ workspaceId, project, onClose, onSaved }: {
  workspaceId: string
  project?: Project
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { session } = useAuth()
  const qc = useQueryClient()
  const [name, setName] = useState(project?.name ?? '')
  const [color, setColor] = useState(project?.color ?? COLORS[0])
  const [description, setDescription] = useState(project?.description ?? '')
  const [start, setStart] = useState(project?.start_date ?? '')
  const [end, setEnd] = useState(project?.end_date ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (start && end && end < start) return setError('La date de rendu doit être après la date de début.')
    setBusy(true)
    const values = { name: name.trim(), color, description, start_date: start || null, end_date: end || null }
    const res = project
      ? await supabase.from('projects').update(values).eq('id', project.id).select('id').single()
      : await supabase.from('projects')
          .insert({ ...values, workspace_id: workspaceId, created_by: session!.user.id }).select('id').single()
    setBusy(false)
    if (res.error) return setError(frenchError(res.error.message))
    await qc.invalidateQueries({ queryKey: ['projects'] })
    onSaved?.(res.data.id)
    onClose()
  }

  return (
    <Modal title={project ? 'Modifier le projet' : 'Nouveau projet'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input className={inputCls} placeholder="Nom (ex. Projet BP)" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <textarea className={inputCls} rows={3} placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="flex gap-2" role="radiogroup" aria-label="Couleur">
          {COLORS.map((c) => (
            <button type="button" key={c} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
              style={{ background: c }}
              className={'h-7 w-7 rounded-full ' + (color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-800' : '')} />
          ))}
        </div>
        <div className="flex gap-3">
          <label className="flex-1 text-sm">Début
            <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="flex-1 text-sm">Rendu final
            <input type="date" className={inputCls} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <p className="text-xs text-slate-400">Si toutes les tâches sont terminées, le projet est archivé tout seul 14 jours après le rendu final.</p>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ghostBtn} onClick={onClose}>Annuler</button>
          <button className={primaryBtn} disabled={busy}>{project ? 'Enregistrer' : 'Créer'}</button>
        </div>
      </form>
    </Modal>
  )
}
