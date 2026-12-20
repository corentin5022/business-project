import { useEffect, useState } from 'react'
import { Check, Circle, CircleCheck } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { formatDateTime } from '../../lib/dates'
import type { Profile, Task } from '../../lib/types'
import { useAuth } from '../auth/AuthProvider'
import { ghostBtn, inputCls } from '../../lib/ui'
import Avatar from '../../components/layout/Avatar'

// « Qui a fait sa part ? » : une case par personne assignée, avec l'heure et une petite note sur la façon dont c'est fait.
export default function PartsPanel({ task, people }: { task: Task; people: Map<string, Profile> }) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const mine = task.task_assignees.find((a) => a.user_id === uid)
  const [note, setNote] = useState(mine?.done_note ?? '')
  useEffect(() => { setNote(mine?.done_note ?? '') }, [mine?.done_note])
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['tasks'] }), qc.invalidateQueries({ queryKey: ['task', task.id] })])
  if (task.task_assignees.length === 0) return null
  const fini = task.task_assignees.filter((a) => a.done_at).length

  async function setDone(done: boolean) {
    setError(null)
    const { error: e } = await supabase.from('task_assignees')
      .update({ done_at: done ? new Date().toISOString() : null, ...(done ? { done_note: note.trim() } : {}) })
      .match({ task_id: task.id, user_id: uid })
    if (e) return setError(frenchError(e.message))
    await refresh()
  }
  async function saveNote() {
    if (!mine?.done_at || note.trim() === mine.done_note) return
    const { error: e } = await supabase.from('task_assignees').update({ done_note: note.trim() }).match({ task_id: task.id, user_id: uid })
    if (e) return setError(frenchError(e.message))
    await refresh()
  }

  return (
    <section>
      <h3 className="mb-1 flex items-center font-medium">Avancement par personne <span className="tnum ml-auto text-xs font-normal text-slate-500">{fini}/{task.task_assignees.length} ont fini</span></h3>
      <ul className="flex flex-col gap-2">
        {task.task_assignees.map((a) => {
          const p = people.get(a.user_id)
          const me = a.user_id === uid
          return (
            <li key={a.user_id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                {me ? (
                  <button type="button" onClick={() => setDone(!a.done_at)} aria-pressed={!!a.done_at} aria-label={a.done_at ? 'Décocher ma part' : 'Cocher ma part'}
                    className={'grid h-6 w-6 shrink-0 place-items-center rounded-full ' + (a.done_at ? 'text-emerald-500' : 'text-slate-400 hover:text-emerald-500')}>
                    {a.done_at ? <CircleCheck size={22} /> : <Circle size={22} strokeWidth={1.8} />}
                  </button>
                ) : (
                  <span className={'grid h-6 w-6 shrink-0 place-items-center ' + (a.done_at ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600')} aria-label={a.done_at ? 'A fini' : 'Pas encore fini'}>
                    {a.done_at ? <CircleCheck size={22} /> : <Circle size={22} strokeWidth={1.8} />}
                  </span>
                )}
                <Avatar profile={p} size={22} />
                <span className="min-w-0 flex-1 truncate font-medium">{p ? p.first_name : 'Quelqu’un'}{me && ' (moi)'}</span>
                <span className="shrink-0 text-xs text-slate-500">{a.done_at ? `fait · ${formatDateTime(a.done_at)}` : 'à faire'}</span>
              </div>
              {a.done_at && !me && a.done_note && <p className="mt-1 pl-8 text-slate-600 dark:text-slate-300">« {a.done_note} »</p>}
              {me && (
                <div className="mt-1.5 flex gap-2 pl-8">
                  <input className={inputCls} placeholder={a.done_at ? 'Comment c’est fait ? (note facultative)' : 'Note facultative : comment tu l’as fait'} value={note} maxLength={500}
                    onChange={(e) => setNote(e.target.value)} onBlur={saveNote} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (a.done_at) void saveNote(); else void setDone(true) } }} aria-label="Note sur ma part" />
                  {!a.done_at && <button type="button" className={ghostBtn + ' shrink-0'} onClick={() => setDone(true)}><Check size={14} /> Fait</button>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
    </section>
  )
}
