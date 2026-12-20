import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useFiles } from '../../hooks/useFiles'
import type { WorkspaceInfo } from '../../hooks/useData'
import { buildReport } from '../../lib/report'
import { inputCls, ghostBtn } from '../../lib/ui'
import { PageHeader, ProgressBar } from '../../components/ui'

const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

// Bilan de fin de projet, sans noms : ce que l'équipe a fait, ce qui a glissé, les moments forts.
export default function ReportPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { data: projects = [] } = useProjects(ws)
  const { data: tasks = [] } = useTasks()
  const { data: files = [] } = useFiles({ workspaceId: ws })
  const [scope, setScope] = useState('all')
  const scoped = useMemo(() => (scope === 'all' ? tasks : tasks.filter((t) => t.project_id === scope)), [tasks, scope])
  const r = useMemo(() => buildReport(scoped), [scoped])
  const ids = useMemo(() => new Set(scoped.map((t) => t.id)), [scoped])
  const { data: moves = [] } = useQuery({
    queryKey: ['report-moves', ws],
    queryFn: async () => {
      const { data, error } = await supabase.from('task_deadline_history').select('task_id, old_due_at, new_due_at').limit(5000)
      if (error) throw error
      return data as { task_id: string; old_due_at: string | null; new_due_at: string | null }[]
    },
    staleTime: 60_000,
  })
  // seule une deadline repoussée (nouvelle date plus tardive) compte comme un glissement
  const slipped = moves.filter((m) => ids.has(m.task_id) && m.old_due_at && m.new_due_at && m.new_due_at > m.old_due_at).length
  const fileCount = scope === 'all' ? files.length : files.filter((f) => f.project_id === scope).length

  const stat = (label: string, value: string | number, hint?: string) => (
    <div className="card p-4"><p className="text-xs uppercase tracking-wide text-slate-400">{label}</p><p className="tnum mt-1 text-3xl font-bold">{value}</p>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</div>
  )
  const lines: string[] = []
  if (r.total === 0) lines.push('Aucune tâche pour le moment : le bilan se remplira au fil du projet.')
  else {
    lines.push(`L’équipe a terminé ${r.done} tâche${r.done > 1 ? 's' : ''} sur ${r.total} (${r.pctDone} %).`)
    if (r.onTimePct !== null) lines.push(`${r.onTime} sur ${r.doneWithDue} ont été rendues dans les temps (${r.onTimePct} %).`)
    if (slipped > 0) lines.push(`${slipped} deadline${slipped > 1 ? 's ont' : ' a'} été repoussée${slipped > 1 ? 's' : ''} en cours de route.`)
    if (r.bestWeek) lines.push(`Le meilleur moment : la semaine du ${fmtDay(r.bestWeek.start)}, avec ${r.bestWeek.count} tâche${r.bestWeek.count > 1 ? 's' : ''} terminée${r.bestWeek.count > 1 ? 's' : ''}.`)
    if (r.overdue > 0) lines.push(`${r.overdue} tâche${r.overdue > 1 ? 's sont' : ' est'} encore en retard.`)
    if (r.blocked > 0) lines.push(`${r.blocked} tâche${r.blocked > 1 ? 's sont' : ' est'} signalée${r.blocked > 1 ? 's' : ''} comme bloquée${r.blocked > 1 ? 's' : ''}.`)
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Bilan" subtitle="Ce que l’équipe a accompli, sans classement individuel."
        actions={<button className={ghostBtn + ' print:hidden'} onClick={() => window.print()}><Printer size={15} /> Imprimer / PDF</button>} />
      <label className="mb-4 block text-sm print:hidden">Périmètre
        <select className={inputCls + ' mt-1 max-w-xs'} value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">Tous les projets</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <div className="card mb-4 p-5">
        <p className="mb-2 text-sm font-semibold">En résumé</p>
        <ul className="list-disc space-y-1 pl-5 text-sm">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        <div className="mt-4"><ProgressBar pct={r.pctDone} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stat('Tâches terminées', `${r.done}/${r.total}`)}
        {stat('Dans les temps', r.onTimePct === null ? '—' : `${r.onTimePct} %`, r.doneWithDue ? `${r.onTime} sur ${r.doneWithDue}` : 'aucune deadline terminée')}
        {stat('Deadlines repoussées', slipped)}
        {stat('En retard', r.overdue)}
        {stat('Semaines actives', r.activeWeeks, 'avec au moins une tâche terminée')}
        {stat('Fichiers déposés', fileCount)}
      </div>
    </div>
  )
}
