import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Modal from '../../components/ui/Modal'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { fromInputValue } from '../../lib/dates'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'
import type { Project } from '../../lib/types'

// Ajout rapide d'une tâche depuis n'importe quelle page (touche « n »).
export default function QuickAddTask({ projects, defaultProject, onClose }: { projects: Project[]; defaultProject?: string; onClose: () => void }) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const [project, setProject] = useState(defaultProject && projects.some((p) => p.id === defaultProject) ? defaultProject : projects[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [mine, setMine] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(0)

  async function save(e: FormEvent, again: boolean) {
    e.preventDefault()
    if (!title.trim() || !project) return
    setBusy(true); setError(null)
    const { data, error: err } = await supabase.from('tasks').insert({ project_id: project, title: title.trim(), due_at: fromInputValue(due), created_by: uid }).select('id').single()
    if (err) { setBusy(false); return setError(frenchError(err.message)) }
    if (mine) { const r = await supabase.from('task_assignees').insert({ task_id: data.id, user_id: uid }); if (r.error) setError(frenchError(r.error.message)) }
    setBusy(false)
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    if (again) { setTitle(''); setDue(''); setAdded((n) => n + 1) } else onClose()
  }

  if (projects.length === 0) return (
    <Modal title="Nouvelle tâche" onClose={onClose}><p className="text-sm">Crée d’abord un projet (bouton + dans le menu de gauche).</p></Modal>
  )
  return (
    <Modal title="Nouvelle tâche" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={(e) => save(e, false)}>
        <input className={inputCls} autoFocus required maxLength={200} placeholder="Que faut-il faire ?" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre de la tâche" />
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <label className="text-sm">Projet
            <select className={inputCls + ' mt-1'} value={project} onChange={(e) => setProject(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="text-sm">Deadline (facultatif)
            <input type="datetime-local" className={inputCls + ' mt-1'} value={due} onChange={(e) => setDue(e.target.value)} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Me l’assigner</label>
        {added > 0 && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">✓ {added} tâche{added > 1 ? 's' : ''} ajoutée{added > 1 ? 's' : ''}.</p>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button className={primaryBtn} disabled={busy || !title.trim()}>Créer</button>
          <button type="button" className={ghostBtn} disabled={busy || !title.trim()} onClick={(e) => save(e, true)}>Créer et en ajouter une autre</button>
          <button type="button" className={ghostBtn} onClick={onClose}>Fermer</button>
        </div>
      </form>
    </Modal>
  )
}
