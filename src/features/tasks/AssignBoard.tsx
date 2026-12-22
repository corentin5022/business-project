import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { tryWrite } from '../../lib/write'
import Avatar from '../../components/layout/Avatar'
import { Empty } from '../../components/ui'
import type { Profile, Task } from '../../lib/types'

// « Répartir » : toutes les tâches ouvertes d'un projet, un clic sur un prénom attribue ou retire.
export default function AssignBoard({ tasks, people, onOpen }: { tasks: Task[]; people: Map<string, Profile>; onOpen: (id: string) => void }) {
  const qc = useQueryClient()
  const [onlyFree, setOnlyFree] = useState(false)
  const [pending, setPending] = useState<Record<string, boolean>>({}) // « tâche:personne » → valeur en cours d'envoi
  const members = [...people.values()]
  const open = tasks.filter((t) => t.status !== 'done').sort((a, b) => (a.due_at ?? '9').localeCompare(b.due_at ?? '9'))
  const has = (t: Task, uid: string) => pending[`${t.id}:${uid}`] ?? t.task_assignees.some((a) => a.user_id === uid)
  const free = (t: Task) => !members.some((m) => has(t, m.id))
  const shown = onlyFree ? open.filter(free) : open

  async function toggle(t: Task, uid: string) {
    const key = `${t.id}:${uid}`
    if (key in pending) return
    const on = !has(t, uid)
    setPending((p) => ({ ...p, [key]: on }))
    await tryWrite(on
      ? supabase.from('task_assignees').upsert({ task_id: t.id, user_id: uid }, { onConflict: 'task_id,user_id', ignoreDuplicates: true })
      : supabase.from('task_assignees').delete().eq('task_id', t.id).eq('user_id', uid))
    await qc.invalidateQueries({ queryKey: ['tasks'] })
    setPending((p) => { const next = { ...p }; delete next[key]; return next })
  }

  if (!open.length) return <Empty>Aucune tâche ouverte à répartir.</Empty>
  return (
    <div className="flex flex-col gap-4">
      <section className="card p-4" aria-label="Charge par personne">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-2 text-sm">
              <Avatar profile={m} size={26} />
              <span className="font-medium">{m.first_name}</span>
              <b className="tnum" data-testid={`charge-${m.first_name}`}>{open.filter((t) => has(t, m.id)).length}</b>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="tnum text-slate-500 dark:text-slate-400">{open.filter(free).length} tâche(s) sans responsable sur {open.length}</span>
          <label className="flex items-center gap-2"><input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />Voir seulement celles-là</label>
        </div>
      </section>

      {shown.length === 0 && <Empty>Tout est réparti. 👍</Empty>}
      <ul className="flex flex-col gap-2">
        {shown.map((t) => (
          <li key={t.id} className="card p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <button type="button" onClick={() => onOpen(t.id)} className="min-w-0 text-left text-sm font-semibold hover:underline">{t.title}</button>
              <span className="tnum text-xs text-slate-400">{t.due_at ? new Date(t.due_at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : 'sans date'}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Responsables de ${t.title}`}>
              {members.map((m) => {
                const on = has(t, m.id)
                return (
                  <button key={m.id} type="button" aria-pressed={on} onClick={() => void toggle(t, m.id)}
                    className={'flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-3 text-sm transition ' + (on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 text-slate-600 hover:border-indigo-400 dark:border-white/15 dark:text-slate-300')}>
                    <Avatar profile={m} size={22} />{m.first_name}
                  </button>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
