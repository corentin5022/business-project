import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import { useSchedule } from '../../hooks/useSchedule'
import { removeSchedule, saveSchedule } from '../../lib/schedule'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'

// Mon emploi du temps (lien iCal NetYpareo, Google Agenda…) : personnel, il n'apparaît que dans MON calendrier et MON accueil.
export default function ScheduleSection({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient()
  const sched = useSchedule()
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  async function save() {
    setBusy(true); setMsg(null)
    try {
      const r = await saveSchedule(workspaceId, url, label)
      setUrl(''); setLabel('')
      setMsg({ ok: true, text: `✓ Emploi du temps synchronisé : ${r.count} cours trouvés à partir du 4 janvier.` })
      await qc.invalidateQueries({ queryKey: ['schedule'] })
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    setBusy(false)
  }
  async function drop() {
    if (!window.confirm('Retirer ton emploi du temps du calendrier ?')) return
    setBusy(true); setMsg(null)
    try { await removeSchedule(workspaceId); await qc.invalidateQueries({ queryKey: ['schedule'] }) }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
    setBusy(false)
  }
  return (
    <section className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-700">
      <h2 className="flex items-center gap-2 font-medium"><CalendarClock size={18} className="text-teal-600" /> Mon emploi du temps</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {sched.data?.configured
          ? <>« {sched.data.label} » est synchronisé : {sched.data.error ? <span className="text-amber-700 dark:text-amber-300">lecture impossible ({sched.data.error})</span> : <>{sched.data.events.length} cours à venir, visibles dans <strong>ton</strong> Calendrier et sur <strong>ton</strong> Accueil. Les autres ne le voient pas.</>}</>
          : 'Colle ici le lien iCal de ton emploi du temps (NetYpareo, Google Agenda…). Il reste privé : seul toi le vois.'}
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <input className={inputCls} placeholder="Lien iCal (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" aria-label="Lien iCal de mon emploi du temps" />
        <input className={inputCls} placeholder="Nom affiché (facultatif, ex. Mes cours)" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} aria-label="Nom de mon emploi du temps" />
        <div className="flex flex-wrap gap-2">
          <button className={primaryBtn} onClick={save} disabled={busy || !url.trim()}>{busy ? 'Vérification…' : sched.data?.configured ? 'Remplacer le lien' : 'Synchroniser'}</button>
          {sched.data?.configured && <button className={ghostBtn} onClick={drop} disabled={busy}>Retirer</button>}
        </div>
        <p className="text-xs text-slate-400">Le lien contient un code privé : il est gardé côté serveur et n’est plus jamais affiché. Seuls les cours à partir du 4 janvier 2027 apparaissent.</p>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={'text-sm ' + (msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>{msg.text}</p>}
      </div>
    </section>
  )
}
