import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import Modal from '../../components/ui/Modal'
import { supabase } from '../../lib/supabase'
import { tryWrite } from '../../lib/write'
import { frenchError } from '../../lib/errors'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { REASONS, REASON_LABELS, dayKey, rangeLabel, upcomingAbsences, type AbsenceReason } from '../../lib/absences'
import { useAbsences } from '../../hooks/useExtras'

const START = '2027-01-04'

// « Quand suis-je peu disponible ? » : examens, stage, vacances… visibles par toute l'équipe.
export default function AbsencesDialog({ workspaceId, uid, onClose }: { workspaceId: string; uid: string; onClose: () => void }) {
  const qc = useQueryClient()
  const { data: all = [] } = useAbsences(workspaceId)
  const today = dayKey(Date.now())
  const mine = upcomingAbsences(all.filter((a) => a.user_id === uid), today)
  const first = today < START ? START : today
  const [from, setFrom] = useState(first)
  const [to, setTo] = useState(first)
  const [reason, setReason] = useState<AbsenceReason>('examens')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['absences'] })

  async function add(e: FormEvent) {
    e.preventDefault()
    if (to < from) return setError('La fin est avant le début.')
    setBusy(true); setError(null)
    const { error: err } = await supabase.from('absences').insert({ workspace_id: workspaceId, user_id: uid, starts_on: from, ends_on: to, reason, note: note.trim() })
    setBusy(false)
    if (err) return setError(frenchError(err.message))
    setNote(''); await refresh()
  }

  return (
    <Modal title="Mes absences" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Indique quand tu seras peu disponible. L’équipe le voit dans le calendrier et sur la page Équipe, pour ne pas te confier une tâche en plein partiel.</p>
      <form onSubmit={add} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Du<input type="date" className={inputCls + ' mt-1'} value={from} min={START} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} required /></label>
          <label className="text-sm">Au (inclus)<input type="date" className={inputCls + ' mt-1'} value={to} min={from} onChange={(e) => setTo(e.target.value)} required /></label>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Motif">
          {REASONS.map((r) => (
            <button type="button" key={r} role="radio" aria-checked={reason === r} onClick={() => setReason(r)}
              className={'rounded-full border px-3 py-1 text-sm ' + (reason === r ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'border-slate-300 dark:border-slate-600')}>{REASON_LABELS[r]}</button>
          ))}
        </div>
        <input className={inputCls} placeholder="Précision (facultatif)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Précision" />
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button className={primaryBtn} disabled={busy}>Ajouter</button>
          <button type="button" className={ghostBtn} onClick={onClose}>Fermer</button>
        </div>
      </form>
      <h3 className="mb-1 mt-5 text-sm font-medium">Mes absences à venir</h3>
      {mine.length === 0 && <p className="text-sm text-slate-400">Aucune.</p>}
      <ul className="flex flex-col gap-1">
        {mine.map((a) => (
          <li key={a.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm dark:bg-slate-900">
            <span className="font-medium">{REASON_LABELS[a.reason]}</span>
            <span className="text-slate-500">{rangeLabel(a)}</span>
            {a.note && <span className="truncate text-slate-400">· {a.note}</span>}
            <button className="ml-auto text-slate-400 hover:text-red-600" aria-label="Supprimer cette absence"
              onClick={async () => { await tryWrite(supabase.from('absences').delete().eq('id', a.id)); refresh() }}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
