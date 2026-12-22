import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { getSchema } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TaskList } from '@tiptap/extension-task-list'
import { TaskItem } from '@tiptap/extension-task-item'
import { prosemirrorJSONToYDoc } from '@tiptap/y-tiptap'
import * as Y from 'yjs'
import { X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { toB64 } from '../../lib/yjsSupabase'
import { reportError } from '../../lib/write'
import { docText, filledActions, meetingDoc, meetingTitle, type Action } from '../../lib/meeting'
import { bpProject } from '../../lib/nav'
import { useProjects } from '../../hooks/useProjects'
import { useAuth } from '../auth/AuthProvider'
import Modal from '../../components/ui/Modal'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import type { Profile } from '../../lib/types'

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
const EMPTY: Action = { what: '', who: '', due: '' }

export default function MeetingModal({ workspaceId, projectId, people, onClose }: {
  workspaceId: string; projectId: string | null; people: Map<string, Profile>; onClose: () => void
}) {
  const uid = useAuth().session!.user.id
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: projects = [] } = useProjects(workspaceId)
  const members = [...people.values()]
  const [date, setDate] = useState(today)
  const [absent, setAbsent] = useState<string[]>([])
  const [decisions, setDecisions] = useState('')
  const [actions, setActions] = useState<Action[]>([{ ...EMPTY }])
  const [chosen, setChosen] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const target = chosen || projectId || bpProject(projects)?.id || projects[0]?.id || ''
  const todo = filledActions(actions)
  // un clic à côté de la fenêtre ne doit pas effacer ce qui a été tapé
  const close = () => { if (!busy && ((!decisions.trim() && !todo.length) || confirm('Abandonner ce compte rendu ?'))) onClose() }
  const change = (i: number, patch: Partial<Action>) => setActions((list) => list.map((a, j) => (j === i ? { ...a, ...patch } : a)))

  async function save() {
    if (todo.length && !target) return setError('Crée d’abord un projet pour y ranger les actions.')
    setBusy(true); setError(null)
    const names = new Map(members.map((m) => [m.id, m.first_name]))
    const doc = meetingDoc({ date, present: members.filter((m) => !absent.includes(m.id)).map((m) => m.id), decisions, actions }, names)
    const schema = getSchema([StarterKit.configure({ undoRedo: false }), TaskList, TaskItem.configure({ nested: true })])
    const ydoc = toB64(Y.encodeStateAsUpdate(prosemirrorJSONToYDoc(schema, doc, 'default')))
    // La note d'abord : si une tâche échoue ensuite, rien n'est perdu et on ne crée pas de doublon en recommençant.
    const note = await supabase.from('notes')
      .insert({ workspace_id: workspaceId, project_id: projectId, title: meetingTitle(date), created_by: uid, ydoc, text_content: docText(doc) })
      .select('id').single()
    if (note.error) { setBusy(false); return setError(frenchError(note.error.message)) }
    let failed = 0
    for (const a of todo) {
      const task = await supabase.from('tasks').insert({
        project_id: target, title: a.what.trim().slice(0, 200), description: `Décidé à la ${meetingTitle(date).replace('Réunion', 'réunion')}.`,
        due_at: a.due ? new Date(`${a.due}T18:00:00`).toISOString() : null, created_by: uid,
      }).select('id').single()
      if (task.error) { failed++; continue }
      if (a.who && (await supabase.from('task_assignees').insert({ task_id: task.data.id, user_id: a.who })).error) failed++
    }
    if (failed) reportError(`Le compte rendu est enregistré, mais ${failed} action(s) n’ont pas pu être créées ou attribuées.`)
    await Promise.all([qc.invalidateQueries({ queryKey: ['notes'] }), qc.invalidateQueries({ queryKey: ['tasks'] })])
    onClose()
    nav(`/notes/${note.data.id}`)
  }

  return (
    <Modal title="Compte rendu de réunion" wide onClose={close}>
      <form className="flex flex-col gap-4 text-sm" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <label className="block font-medium">Date<input type="date" required className={inputCls + ' mt-1 block max-w-48'} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <fieldset>
          <legend className="font-medium">Présents</legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {members.map((m) => (
              <label key={m.id} className="flex items-center gap-1.5">
                <input type="checkbox" checked={!absent.includes(m.id)} onChange={(e) => setAbsent((x) => (e.target.checked ? x.filter((id) => id !== m.id) : [...x, m.id]))} />{m.first_name}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="font-medium">Décisions <span className="font-normal text-slate-400">(une par ligne)</span>
          <textarea className={inputCls + ' mt-1'} rows={3} value={decisions} onChange={(e) => setDecisions(e.target.value)} />
        </label>
        <fieldset>
          <legend className="font-medium">Actions à faire <span className="font-normal text-slate-400">(chacune devient une tâche)</span></legend>
          <div className="mt-1 flex flex-col gap-2">
            {actions.map((a, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input aria-label={`Action ${i + 1}`} placeholder="Quoi ?" maxLength={200} className={inputCls + ' min-w-48 flex-1'} value={a.what} onChange={(e) => change(i, { what: e.target.value })} />
                <select aria-label={`Responsable de l’action ${i + 1}`} className={inputCls + ' !w-36'} value={a.who} onChange={(e) => change(i, { who: e.target.value })}>
                  <option value="">Qui ?</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.first_name}</option>)}
                </select>
                <input aria-label={`Échéance de l’action ${i + 1}`} type="date" className={inputCls + ' !w-40'} value={a.due} onChange={(e) => change(i, { due: e.target.value })} />
                {actions.length > 1 && <button type="button" aria-label={`Retirer l’action ${i + 1}`} className="rounded p-1 text-slate-400 hover:text-red-600" onClick={() => setActions((l) => l.filter((_, j) => j !== i))}><X size={15} /></button>}
              </div>
            ))}
          </div>
          <button type="button" className="mt-2 text-indigo-600 hover:underline dark:text-indigo-300" onClick={() => setActions((l) => [...l, { ...EMPTY }])}>+ Ajouter une action</button>
        </fieldset>
        {todo.length > 0 && projects.length > 0 && (
          <label className="font-medium">Ranger les tâches dans
            <select className={inputCls + ' mt-1 max-w-72'} value={target} onChange={(e) => setChosen(e.target.value)}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ghostBtn} onClick={close} disabled={busy}>Annuler</button>
          <button className={primaryBtn} disabled={busy}>{busy ? 'Enregistrement…' : todo.length ? `Enregistrer et créer ${todo.length} tâche${todo.length > 1 ? 's' : ''}` : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
