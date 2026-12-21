import { FIGURES, estimates, fmtEuro } from '../../lib/bpFigures'
import { Section } from '../../components/ui'
import BpField from './BpField'
import type { BpRow } from '../../hooks/useBp'
import { timeAgo } from '../../lib/dates'

export default function FiguresTab({ values, rows, people, save }: {
  values: Record<string, string>; rows: BpRow[]; people: Map<string, string>; save: (key: string, v: string) => Promise<void>
}) {
  const est = estimates(values)
  const meta = new Map(rows.filter((r) => r.kind === 'chiffre').map((r) => [r.key, r]))
  const owners = [...new Set(FIGURES.map((f) => f.owner))]
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="flex flex-col gap-5 lg:col-span-2">
        <p className="text-sm text-slate-500">Les chiffres que chaque bloc remet au responsable des finances pour la matrice BPF (Excel). Mets à jour une valeur dès qu’elle change : on voit qui l’a modifiée en dernier. La matrice Excel reste l’outil de calcul.</p>
        {owners.map((o) => (
          <Section key={o} title={o}>
            <div className="grid gap-3 px-3 pb-2 sm:grid-cols-2">
              {FIGURES.filter((f) => f.owner === o).map((f) => {
                const m = meta.get(f.key)
                return (
                  <div key={f.key}>
                    <BpField label={f.label} type="number" suffix={f.unit} value={values[f.key] ?? ''} onSave={(v) => save(f.key, v)} />
                    {m && m.value !== '' && <p className="mt-0.5 text-[11px] text-slate-400">Modifié par {m.updated_by ? people.get(m.updated_by) ?? 'un membre' : 'un membre'} · {timeAgo(m.updated_at)}</p>}
                  </div>
                )
              })}
            </div>
          </Section>
        ))}
      </div>
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="card p-5">
          <p className="text-sm font-semibold">Estimations rapides</p>
          <dl className="mt-3 space-y-3 text-sm">
            <div><dt className="text-xs text-slate-500">CA annuel TTC estimé</dt><dd className="tnum text-xl font-bold text-indigo-600 dark:text-indigo-300">{est.ca !== null ? fmtEuro(est.ca) : '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Investissements de départ (fonds + travaux + équipements)</dt><dd className="tnum text-xl font-bold">{est.investissements !== null ? fmtEuro(est.investissements) : '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Masse salariale / CA HT</dt><dd className="tnum text-xl font-bold">{est.partSalaires !== null ? `${est.partSalaires} %` : '—'}</dd><dd className="text-[11px] text-slate-400">Repère habituel en restauration : environ 35 à 45 %.</dd></div>
            <div><dt className="text-xs text-slate-500">Loyer annuel</dt><dd className="tnum text-xl font-bold">{est.loyerAnnuel !== null ? fmtEuro(est.loyerAnnuel) : '—'}</dd></div>
          </dl>
          <p className="mt-3 text-[11px] text-slate-400">Estimations simples (couverts × ticket × jours, TVA à 10 %) pour vérifier la cohérence : ce ne sont pas les chiffres du dossier.</p>
        </div>
      </aside>
    </div>
  )
}
