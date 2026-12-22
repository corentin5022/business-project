import { useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { groupBp, useBpData, useBpSave } from '../../hooks/useBp'
import { PageHeader } from '../../components/ui'
import DeadlinesTab from './DeadlinesTab'
import EvalTab from './EvalTab'
import CardTab from './CardTab'
import FiguresTab from './FiguresTab'
import QuestionsTab from './QuestionsTab'
import OralTab from './OralTab'
import ShortcutsTab from './ShortcutsTab'

const TABS = [
  { id: 'echeances', label: 'Échéances' },
  { id: 'eval', label: 'Auto-évaluation' },
  { id: 'carte', label: 'Carte d’identité' },
  { id: 'chiffres', label: 'Chiffres clés' },
  { id: 'jury', label: 'Questions du jury' },
  { id: 'oral', label: 'Répétition d’oral' },
  { id: 'raccourcis', label: 'Raccourcis' },
] as const
type TabId = (typeof TABS)[number]['id']

// Tout pour préparer le Business Plan : échéances, grille de notation, formulaire du projet, chiffres, questions, minuteur.
export default function DossierPage({ info, embedded }: { info: NonNullable<WorkspaceInfo>; embedded?: boolean }) {
  const ws = info.workspace.id
  const { session } = useAuth()
  const uid = session!.user.id
  const [tab, setTab] = useState<TabId>('echeances')
  const { data: rows = [] } = useBpData(ws)
  const data = useMemo(() => groupBp(rows), [rows])
  const save = useBpSave(ws, uid)
  const { data: members } = useMembers(ws)
  const list = useMemo(() => (members ?? []).map((m) => ({ id: m.user_id, name: m.profiles?.first_name ?? 'Membre' })), [members])
  const people = useMemo(() => new Map(list.map((m) => [m.id, m.name])), [list])

  return (
    <div className="max-w-6xl">
      {embedded
        ? <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Rendu écrit le 10 février 2027, soutenance le 17 février 2027.</p>
        : <PageHeader eyebrow="Business Plan" title="Dossier et soutenance" subtitle="Rendu écrit le 10 février 2027, soutenance le 17 février 2027." />}
      <div className="mb-5 flex flex-wrap gap-1.5" role="tablist" aria-label="Sections du dossier">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={'rounded-lg px-3 py-1.5 text-sm font-medium transition ' + (tab === t.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10')}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'echeances' && <DeadlinesTab ws={ws} uid={uid} check={data.check} save={(k, key, v) => save(k, key, v)} />}
      {tab === 'eval' && <EvalTab data={data} save={(k, key, v) => save(k, key, v)} />}
      {tab === 'carte' && <CardTab values={data.carte} save={(key, v) => save('carte', key, v)} />}
      {tab === 'chiffres' && <FiguresTab values={data.chiffre} rows={rows} people={people} save={(key, v) => save('chiffre', key, v)} />}
      {tab === 'jury' && <QuestionsTab ws={ws} uid={uid} people={people} />}
      {tab === 'oral' && <OralTab members={list} />}
      {tab === 'raccourcis' && <ShortcutsTab ws={ws} uid={uid} isAdmin={info.role === 'admin'} />}
    </div>
  )
}

