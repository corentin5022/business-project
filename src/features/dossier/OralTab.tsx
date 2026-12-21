import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import { ORAL_SECONDS, balanceAlerts, fmtClock, shares } from '../../lib/oralTimer'

// Minuteur de répétition : 20 minutes, on touche le nom de celui qui parle, on voit l'équilibre du temps de parole.
export default function OralTab({ members }: { members: { id: string; name: string }[] }) {
  const ids = members.map((m) => m.id)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [times, setTimes] = useState<Record<string, number>>({})
  const [current, setCurrent] = useState<string | null>(null)
  const last = useRef<number | null>(null)
  const currentRef = useRef<string | null>(null)
  currentRef.current = current

  useEffect(() => {
    if (!running) { last.current = null; return }
    last.current = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const dt = (now - (last.current ?? now)) / 1000
      last.current = now
      setElapsed((e) => e + dt)
      const c = currentRef.current
      if (c) setTimes((t) => ({ ...t, [c]: (t[c] ?? 0) + dt }))
    }, 250)
    return () => clearInterval(id)
  }, [running])

  const remaining = ORAL_SECONDS - elapsed
  const over = remaining < 0
  const sh = shares(times, ids)
  const alerts = balanceAlerts(times, ids)
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? ''
  function reset() { setRunning(false); setElapsed(0); setTimes({}); setCurrent(null) }
  function pick(id: string) { setCurrent(id); if (!running) setRunning(true) }

  return (
    <div className="max-w-3xl">
      <p className="mb-4 text-sm text-slate-500">Lance le chrono, puis touche le nom de la personne qui parle. L’équipe voit en direct qui parle trop ou pas assez : la grille note l’équilibre du temps de parole et le respect des 20 minutes. Cet écran ne garde rien : il sert à répéter.</p>
      <div className="card p-6 text-center">
        <p className={'tnum text-6xl font-bold ' + (over ? 'text-red-600' : remaining < 120 ? 'text-amber-600' : '')} aria-live="off">{over ? '+' : ''}{fmtClock(Math.abs(remaining))}</p>
        <p className="mt-1 text-sm text-slate-500">{over ? 'Temps dépassé !' : remaining < 120 ? 'Il reste moins de 2 minutes' : 'Temps restant sur 20 minutes'}</p>
        <div className="mt-4 flex justify-center gap-2">
          <button className={primaryBtn} onClick={() => setRunning((r) => !r)}>{running ? <><Pause size={15} /> Pause</> : <><Play size={15} /> {elapsed > 0 ? 'Reprendre' : 'Démarrer'}</>}</button>
          <button className={ghostBtn} onClick={reset}><RotateCcw size={15} /> Remettre à zéro</button>
        </div>
      </div>
      <h3 className="mb-2 mt-5 text-sm font-semibold">Qui parle ?</h3>
      {members.length === 0 && <p className="text-sm text-slate-400">Aucun membre dans l’espace.</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {members.map((m) => {
          const s = sh.find((x) => x.id === m.id)!
          const a = alerts.find((x) => x.id === m.id)
          const active = current === m.id && running
          return (
            <li key={m.id}>
              <button onClick={() => pick(m.id)} aria-pressed={current === m.id}
                className={'w-full rounded-xl border p-3 text-left transition ' + (active ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5')}>
                <span className="flex items-center justify-between font-medium">{m.name}<span className="tnum text-sm text-slate-500">{fmtClock(s.seconds)} · {s.pct} %</span></span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"><span className={'block h-full rounded-full ' + (a ? 'bg-amber-500' : 'bg-indigo-500')} style={{ width: `${s.pct}%` }} /></span>
                {a && <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">{a.kind === 'too-much' ? 'Parle beaucoup plus que les autres' : 'Parle très peu : laissez-lui la parole'}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {alerts.length === 0 && elapsed >= 120 && <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">Le temps de parole est bien équilibré pour l’instant.</p>}
      <p className="mt-4 text-xs text-slate-400">{ids.length > 1 ? `Équilibre idéal pour ${ids.length} personnes : ${Math.round(100 / ids.length)} % chacun.` : ''}{current ? ` Actuellement : ${nameOf(current)}.` : ''}</p>
    </div>
  )
}
