import { useState } from 'react'
import { BONUS_POINTS, GRIDS, MALUS_LABEL, MALUS_MAX, biggestGaps, clamp, totals, type GridKind } from '../../lib/bpGrid'
import { Section } from '../../components/ui'
import { frenchError } from '../../lib/errors'

export default function EvalTab({ data, save }: {
  data: { ecrit: Record<string, string>; oral: Record<string, string> }
  save: (kind: GridKind, key: string, value: string) => Promise<void>
}) {
  const [kind, setKind] = useState<GridKind>('ecrit')
  const [error, setError] = useState<string | null>(null)
  const values = data[kind]
  const t = totals(kind, values)
  const gaps = biggestGaps(kind, values)
  const set = (key: string, v: string) => save(kind, key, v).catch((e) => setError(frenchError((e as Error).message)))
  const grid = GRIDS[kind]
  const maxTotal = grid.reduce((s, c) => s + c.max, 0)
  const groups: { part: 'fond' | 'forme'; title: string; score: number }[] = [
    { part: 'fond', title: kind === 'ecrit' ? 'Fond du dossier' : 'Fond de la présentation', score: t.fond },
    { part: 'forme', title: kind === 'ecrit' ? 'Forme du dossier' : 'Forme de la présentation', score: t.forme },
  ]
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="flex flex-col gap-5 lg:col-span-2">
        <div className="flex gap-2" role="tablist" aria-label="Épreuve">
          {(['ecrit', 'oral'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
              className={'rounded-lg px-3 py-1.5 text-sm font-medium ' + (kind === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200')}>
              {k === 'ecrit' ? 'Épreuve écrite (dossier)' : 'Épreuve orale (20 min)'}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">Une note commune à l’équipe : mets les points que vous pensez obtenir aujourd’hui sur chaque critère. Tout le monde voit les mêmes notes, mises à jour en direct.</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {groups.map((g) => (
          <Section key={g.part} title={g.title} count={undefined} action={<span className="tnum font-semibold">{g.score} / {grid.filter((c) => c.part === g.part).reduce((s, c) => s + c.max, 0)}</span>}>
            <ul className="flex flex-col divide-y divide-slate-100 dark:divide-white/5">
              {grid.filter((c) => c.part === g.part).map((c) => (
                <li key={c.key} className="flex items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{c.label}</p>
                    <p className="text-xs text-slate-400">{c.hint}</p>
                  </div>
                  <ScoreInput label={c.label} max={c.max} value={values[c.key] ?? ''} onSave={(v) => set(c.key, v)} />
                </li>
              ))}
            </ul>
          </Section>
        ))}
        <Section title="Bonus et malus">
          <ul className="flex flex-col divide-y divide-slate-100 dark:divide-white/5">
            <li className="flex items-center gap-3 px-3 py-2">
              <div className="flex-1"><p className="text-sm font-medium">« Deviendriez-vous actionnaire du projet ? »</p><p className="text-xs text-slate-400">Oui = +{BONUS_POINTS} points</p></div>
              <input type="checkbox" aria-label="Le jury deviendrait actionnaire" className="h-5 w-5 accent-indigo-600" checked={values.bonus === String(BONUS_POINTS)} onChange={(e) => set('bonus', e.target.checked ? String(BONUS_POINTS) : '0')} />
            </li>
            <li className="flex items-center gap-3 px-3 py-2">
              <div className="flex-1"><p className="text-sm font-medium">{MALUS_LABEL[kind]}</p><p className="text-xs text-slate-400">Jusqu’à −{MALUS_MAX[kind]} points (nombre à retirer)</p></div>
              <ScoreInput label={MALUS_LABEL[kind]} max={MALUS_MAX[kind]} value={values.malus ?? ''} onSave={(v) => set('malus', v)} negative />
            </li>
          </ul>
        </Section>
      </div>
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="card p-5">
          <p className="text-xs font-medium text-slate-500">Total estimé</p>
          <p className="tnum mt-1 text-4xl font-bold text-indigo-600 dark:text-indigo-300">{t.total}<span className="text-lg font-semibold text-slate-400"> / {maxTotal}</span></p>
          <p className="text-[11px] text-slate-400">+ {BONUS_POINTS} points de bonus possibles</p>
          <p className="tnum mt-1 text-lg font-semibold">{t.outOf20} / 20</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${clamp((t.total / maxTotal) * 100, 0, 100)}%` }} /></div>
          {(t.bonus > 0 || t.malus > 0) && <p className="mt-2 text-xs text-slate-500">{t.bonus > 0 && `+${t.bonus} bonus `}{t.malus > 0 && `−${t.malus} malus`}</p>}
        </div>
        <div className="card mt-4 p-5">
          <p className="text-sm font-semibold">Où gagner des points ?</p>
          {gaps.length === 0
            ? <p className="mt-2 text-sm text-slate-500">Tout est au maximum : bravo !</p>
            : <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">{gaps.map((g) => <li key={g.key}><b>{g.label}</b> <span className="text-slate-500">: encore {g.gap} point{g.gap > 1 ? 's' : ''} possible{g.gap > 1 ? 's' : ''}</span></li>)}</ol>}
        </div>
      </aside>
    </div>
  )
}

function ScoreInput({ label, max, value, onSave, negative }: { label: string; max: number; value: string; onSave: (v: string) => void; negative?: boolean }) {
  const [v, setV] = useState(value)
  const [prev, setPrev] = useState(value)
  if (value !== prev) { setPrev(value); setV(value) } // met à jour la case quand un coéquipier change la note
  return (
    <span className="flex shrink-0 items-center gap-1">
      {negative && <span className="text-slate-400">−</span>}
      <input type="number" inputMode="numeric" min={0} max={max} step={1} aria-label={label} value={v}
        className="tnum w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-600 dark:bg-slate-900"
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if (v === '') { if (value !== '') onSave(''); return }
          const n = clamp(Math.round(Number(v)) || 0, 0, max)
          setV(String(n)); if (String(n) !== value) onSave(String(n))
        }} />
      <span className="w-8 text-xs text-slate-400">/ {max}</span>
    </span>
  )
}
