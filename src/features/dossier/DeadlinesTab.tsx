import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { frenchError } from '../../lib/errors'
import { BP_DATES, ORAL_CHECKS, WRITTEN_CHECKS, checkProgress, countdownLabel, daysUntil, type CheckItem } from '../../lib/bp'
import { createBpProject } from '../../lib/bpCreate'
import { primaryBtn } from '../../lib/ui'
import { Section } from '../../components/ui'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { bpProject } from '../../lib/nav'
import { TEMPLATE_TASKS } from '../../lib/bpTemplate'

export function CountdownCards() {
  const items = [
    { label: 'Rendu écrit', date: BP_DATES.written, text: 'mercredi 10 février 2027' },
    { label: 'Soutenance', date: BP_DATES.defense, text: 'mercredi 17 février 2027' },
  ]
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((i) => {
        const d = daysUntil(i.date)
        const tone = d < 0 ? 'text-slate-400' : d <= 3 ? 'text-red-600 dark:text-red-400' : d <= 10 ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-300'
        return (
          <div key={i.label} className="card p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{i.label}</p>
            <p className={`tnum mt-1 text-3xl font-bold ${tone}`}>{d < 0 ? '—' : d === 0 ? 'Aujourd’hui' : `J-${d}`}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{i.text} · {countdownLabel(d)}</p>
          </div>
        )
      })}
    </div>
  )
}

function Checklist({ title, items, values, onToggle }: { title: string; items: CheckItem[]; values: Record<string, string>; onToggle: (key: string, on: boolean) => void }) {
  const p = checkProgress(items, values)
  return (
    <Section title={title} count={p.done}>
      <div className="px-3 pb-2">
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700" role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${title} : ${p.pct} %`}>
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${p.pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-slate-500">{p.done} / {p.total} ({p.pct} %)</p>
      </div>
      <ul className="flex flex-col">
        {items.map((i) => {
          const on = values[i.key] === '1'
          return (
            <li key={i.key}>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg px-3 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-600" checked={on} onChange={(e) => onToggle(i.key, e.target.checked)} />
                <span className={on ? 'text-slate-400 line-through' : ''}>{i.label}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

export default function DeadlinesTab({ ws, uid, check, save }: {
  ws: string; uid: string; check: Record<string, string>; save: (kind: 'check', key: string, value: string) => Promise<void>
}) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: projects = [] } = useProjects(ws, { all: true })
  const target = bpProject(projects) // « Business Project » s'il existe : on le remplit au lieu d'en créer un autre
  const { data: tasks = [] } = useTasks(target?.id)
  const done = !!target && tasks.some((t) => t.project_id === target.id && TEMPLATE_TASKS.some((m) => m.title === t.title))
  const count = TEMPLATE_TASKS.length
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function create() {
    if (!confirm(target ? `Ajouter dans « ${target.name} » les ${count} tâches, leurs sous-tâches, leurs dates et les 2 jalons ?` : `Créer le projet « Business Plan » avec ses ${count} tâches, leurs sous-tâches, leurs dates et les 2 jalons ?`)) return
    setBusy(true); setError(null)
    try {
      const id = await createBpProject(ws, uid, target)
      await Promise.all([qc.invalidateQueries({ queryKey: ['projects'] }), qc.invalidateQueries({ queryKey: ['tasks'] }), qc.invalidateQueries({ queryKey: ['calendar-events'] }), qc.invalidateQueries({ queryKey: ['deps'] })])
      nav(`/projets/${id}?onglet=repartir`)
    } catch (e) { setError(frenchError((e as Error).message)) }
    setBusy(false)
  }
  const toggle = (key: string, on: boolean) => save('check', key, on ? '1' : '0').catch((e) => setError(frenchError((e as Error).message)))
  return (
    <div className="flex flex-col gap-5">
      <CountdownCards />
      <Section title="Modèle de tâches du Business Plan">
        <div className="px-3 pb-2 text-sm text-slate-600 dark:text-slate-300">
          <p>{target ? <>Ajoute d’un clic dans « {target.name} »</> : <>Crée d’un clic le projet « Business Plan » avec</>} les {count} tâches du dossier et de l’oral : une tâche par partie notée, les critères de la grille en sous-tâches, les dates à rebours depuis le 10 et le 17 février, et les jalons dans le calendrier. Il ne reste qu’à <b>assigner</b> chaque tâche et ajuster les dates.</p>
          {done
            ? <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">Les tâches du modèle sont déjà dans « {target!.name} » : le bouton est désactivé pour éviter les doublons.</p>
            : <button className={primaryBtn + ' mt-3'} onClick={create} disabled={busy}>{busy ? 'Ajout…' : target ? 'Ajouter les tâches du modèle' : 'Créer le projet depuis le modèle'}</button>}
          {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
        </div>
      </Section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Checklist title="Checklist du rendu écrit" items={WRITTEN_CHECKS} values={check} onToggle={toggle} />
        <Checklist title="Checklist de la soutenance" items={ORAL_CHECKS} values={check} onToggle={toggle} />
      </div>
    </div>
  )
}
