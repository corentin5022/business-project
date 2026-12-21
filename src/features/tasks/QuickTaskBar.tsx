import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import AssigneePicker from '../../components/AssigneePicker'
import { frenchError } from '../../lib/errors'
import { DUE_PRESETS, createTask, evening, presetDay, type DuePreset } from '../../lib/quickTask'
import { inputCls, primaryBtn } from '../../lib/ui'
import { LAST_PROJECT_KEY } from './QuickAddTask'
import type { Project } from '../../lib/types'

// Barre de création directement dans « Mes tâches » : on tape, on choisit qui et quand, Entrée.
export default function QuickTaskBar({ projects, people, uid }: { projects: Project[]; people: { id: string; name: string }[]; uid: string }) {
  const qc = useQueryClient()
  const remembered = localStorage.getItem(LAST_PROJECT_KEY)
  const [project, setProject] = useState(projects.find((p) => p.id === remembered)?.id ?? projects[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [dayKey, setDayKey] = useState<DuePreset | ''>('')
  const [custom, setCustom] = useState('')
  const [assignees, setAssignees] = useState<string[]>([uid])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  if (projects.length === 0) return null
  const day = custom || (dayKey ? presetDay(dayKey) : '')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !project) return
    setBusy(true); setError(null)
    const { error: err } = await createTask({ project, title, due: day ? evening(day) : '', assignees, uid })
    setBusy(false)
    if (err) return setError(frenchError(err))
    localStorage.setItem(LAST_PROJECT_KEY, project)
    setFlash(`« ${title.trim()} » créée`); setTimeout(() => setFlash(null), 2500)
    setTitle(''); setDayKey(''); setCustom('') // on garde le projet et les responsables : pratique pour en enchaîner plusieurs
    await qc.invalidateQueries({ queryKey: ['tasks'] })
  }

  return (
    <form onSubmit={submit} className="card mb-5 flex flex-col gap-2.5 p-3">
      <div className="flex flex-wrap gap-2">
        <input className={inputCls + ' min-w-48 flex-1'} maxLength={200} placeholder="Nouvelle tâche… (Entrée pour créer)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre de la nouvelle tâche" />
        <select className={inputCls + ' !w-auto max-w-48'} value={project} onChange={(e) => setProject(e.target.value)} aria-label="Projet">{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <button className={primaryBtn} disabled={busy || !title.trim()}><Plus size={15} /> Créer</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Deadline">
          <span className="text-slate-500">Pour :</span>
          {DUE_PRESETS.map((p) => (
            <button type="button" key={p.id} aria-pressed={dayKey === p.id && !custom} onClick={() => { setDayKey(dayKey === p.id ? '' : p.id); setCustom('') }}
              className={'rounded-full border px-2.5 py-0.5 transition ' + (dayKey === p.id && !custom ? 'border-indigo-500 bg-indigo-600 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-white/10')}>{p.label}</button>
          ))}
          <input type="date" className={inputCls + ' !w-auto !py-0.5'} value={custom} onChange={(e) => { setCustom(e.target.value); setDayKey('') }} aria-label="Autre date" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-500">Pour qui :</span>
          <AssigneePicker people={people} value={assignees} onChange={setAssignees} meId={uid} />
        </div>
      </div>
      {flash && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">✓ {flash}</p>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </form>
  )
}
