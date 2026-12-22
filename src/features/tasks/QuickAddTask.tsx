import { useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Modal from '../../components/ui/Modal'
import AssigneePicker from '../../components/AssigneePicker'
import { frenchError } from '../../lib/errors'
import { DUE_PRESETS, createTask, evening, presetDay } from '../../lib/quickTask'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { useMembers } from '../../hooks/useData'
import { useAuth } from '../auth/AuthProvider'
import type { Project } from '../../lib/types'

export const LAST_PROJECT_KEY = 'bp-quick-project'

// Ajout rapide d'une tâche depuis n'importe quelle page (touche « n ») : titre, projet, deadline en un clic, responsables.
export default function QuickAddTask({ projects, defaultProject, onClose }: { projects: Project[]; defaultProject?: string; onClose: () => void }) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: members } = useMembers(projects[0]?.workspace_id)
  const people = useMemo(() => (members ?? []).map((m) => ({ id: m.user_id, name: m.profiles?.first_name ?? 'Membre' })), [members])
  const remembered = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_PROJECT_KEY) : null
  const initial = [defaultProject, remembered].find((id) => id && projects.some((p) => p.id === id)) ?? projects[0]?.id ?? ''
  const [project, setProject] = useState(initial)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [assignees, setAssignees] = useState<string[]>([uid])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(0)

  async function save(e: FormEvent, again: boolean) {
    e.preventDefault()
    if (!title.trim() || !project) return
    setBusy(true); setError(null)
    const { error: err } = await createTask({ project, title, due, assignees, uid })
    setBusy(false)
    if (err) return setError(frenchError(err))
    localStorage.setItem(LAST_PROJECT_KEY, project)
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    if (again) { setTitle(''); setDue(''); setAdded((n) => n + 1) } else onClose()
  }

  const close = () => { if (!title.trim() || window.confirm('Fermer sans créer la tâche ?')) onClose() }

  if (projects.length === 0) return (
    <Modal title="Nouvelle tâche" onClose={onClose}><p className="text-sm">Crée d’abord un projet (bouton + dans le menu de gauche).</p></Modal>
  )
  return (
    <Modal title="Nouvelle tâche" onClose={close}>
      <form className="flex flex-col gap-3" onSubmit={(e) => save(e, false)}>
        <input className={inputCls} autoFocus required maxLength={200} placeholder="Que faut-il faire ?" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre de la tâche" />
        <label className="text-sm">Projet
          <select className={inputCls + ' mt-1'} value={project} onChange={(e) => setProject(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="text-sm">
          <span>Deadline (facultatif)</span>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {DUE_PRESETS.map((p) => (
              <button type="button" key={p.id} className={ghostBtn + ' !px-2.5 !py-1'} onClick={() => setDue(evening(presetDay(p.id)))}>{p.label}</button>
            ))}
            <input type="datetime-local" className={inputCls + ' !w-auto'} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Deadline" />
          </div>
        </div>
        <div className="text-sm">
          <span>Responsables</span>
          <div className="mt-1"><AssigneePicker people={people} value={assignees} onChange={setAssignees} meId={uid} /></div>
        </div>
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
