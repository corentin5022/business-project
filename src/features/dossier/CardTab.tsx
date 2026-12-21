import { CARD_FIELDS } from '../../lib/bpFigures'
import { Section } from '../../components/ui'
import BpField from './BpField'

export default function CardTab({ values, save }: { values: Record<string, string>; save: (key: string, v: string) => Promise<void> }) {
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <p className="text-sm text-slate-500">Le formulaire « Carte d’identité du projet » de l’école, rempli à plusieurs. Chaque case s’enregistre toute seule quand tu en sors, et tout le monde voit les mêmes réponses.</p>
      {CARD_FIELDS.map((s) => (
        <Section key={s.section} title={s.section}>
          <div className="flex flex-col gap-3 px-3 pb-2">
            {s.fields.map((f) => <BpField key={f.key} label={f.label} hint={f.hint} multiline={f.multiline} value={values[f.key] ?? ''} onSave={(v) => save(f.key, v)} />)}
          </div>
        </Section>
      ))}
    </div>
  )
}
