import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { tryWrite } from '../../lib/write'
import { frenchError } from '../../lib/errors'
import { inputCls, primaryBtn } from '../../lib/ui'
import { Empty } from '../../components/ui'
import { useBpQuestions, type BpQuestion } from '../../hooks/useBp'
import BpField from './BpField'

export const THEMES: Record<string, string> = {
  concept: 'Concept', offre: 'Offre', marche: 'Marché', operations: 'Opérations', juridique: 'Juridique', finances: 'Finances', autre: 'Autre',
}
const STARTERS: [string, string][] = [
  ['finances', 'Quel est votre seuil de rentabilité et à quel moment l’atteignez-vous ?'],
  ['finances', 'Comment avez-vous estimé votre chiffre d’affaires de la première année ?'],
  ['finances', 'Que se passe-t-il si votre fréquentation est 20 % plus faible que prévu ?'],
  ['concept', 'Qu’est-ce qui vous différencie vraiment de vos concurrents directs ?'],
  ['marche', 'Pourquoi cet emplacement ? Quelle est votre zone de chalandise ?'],
  ['offre', 'Comment avez-vous fixé vos prix ? Quelle marge visez-vous sur la carte ?'],
  ['operations', 'Comment organisez-vous le sourcing et que faites-vous des invendus ?'],
  ['juridique', 'Pourquoi cette forme juridique et comment sont répartis les rôles entre associés ?'],
]

export default function QuestionsTab({ ws, uid, people }: { ws: string; uid: string; people: Map<string, string> }) {
  const qc = useQueryClient()
  const { data: questions = [] } = useBpQuestions(ws)
  const [question, setQuestion] = useState('')
  const [theme, setTheme] = useState('finances')
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState<string | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['bp-questions'] })

  async function add(e: FormEvent, text = question, th = theme) {
    e.preventDefault()
    if (!text.trim()) return
    setError(null)
    const { error: err } = await supabase.from('bp_questions').insert({ workspace_id: ws, theme: th, question: text.trim(), created_by: uid })
    if (err) return setError(frenchError(err.message))
    if (text === question) setQuestion('')
    refresh()
  }
  async function saveAnswer(q: BpQuestion, answer: string) {
    const { error: err } = await supabase.from('bp_questions').update({ answer, answered_by: uid }).eq('id', q.id)
    if (err) throw err
    refresh()
  }
  async function remove(q: BpQuestion) {
    if (!confirm('Supprimer cette question ?')) return
    await tryWrite(supabase.from('bp_questions').delete().eq('id', q.id))
    refresh()
  }
  const shown = questions.filter((q) => filter === 'all' || q.theme === filter)
  const unanswered = questions.filter((q) => !q.answer.trim()).length
  const existing = new Set(questions.map((q) => q.question))
  return (
    <div className="max-w-3xl">
      <p className="mb-4 text-sm text-slate-500">Le jury pose environ 8 questions après les 20 minutes, et chaque membre doit pouvoir répondre. Note ici les questions probables et les réponses que vous préparez : sert-en comme support de répétition.</p>
      <form onSubmit={add} className="card mb-4 flex flex-col gap-2 p-4 sm:flex-row">
        <select className={inputCls + ' sm:w-40'} value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Thème">
          {Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input className={inputCls} placeholder="Une question que le jury pourrait poser…" maxLength={500} value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Question" />
        <button className={primaryBtn} disabled={!question.trim()}>Ajouter</button>
      </form>
      {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
      {questions.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <select className={inputCls + ' !w-auto'} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer par thème">
            <option value="all">Tous les thèmes</option>
            {Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <span className="text-slate-500">{questions.length} question{questions.length > 1 ? 's' : ''} · {unanswered} sans réponse</span>
        </div>
      )}
      {questions.length === 0 && <Empty>Aucune question pour l’instant. Ajoute-en une ci-dessus, ou pars des exemples plus bas.</Empty>}
      <ul className="flex flex-col gap-3">
        {shown.map((q) => (
          <li key={q.id} className="card p-4">
            <div className="flex items-start gap-2">
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">{THEMES[q.theme] ?? q.theme}</span>
              <p className="min-w-0 flex-1 font-medium">{q.question}</p>
              {(q.created_by === uid) && <button className="text-slate-400 hover:text-red-600" aria-label="Supprimer la question" onClick={() => remove(q)}><Trash2 size={15} /></button>}
            </div>
            <div className="mt-2">
              <BpField label="Réponse préparée" multiline value={q.answer} placeholder="La réponse que l’équipe donnera…" onSave={(v) => saveAnswer(q, v)} />
              {q.answered_by && q.answer && <p className="mt-0.5 text-[11px] text-slate-400">Dernière réponse par {people.get(q.answered_by) ?? 'un membre'}</p>}
            </div>
          </li>
        ))}
      </ul>
      <h3 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-slate-400">Exemples de questions</h3>
      <ul className="flex flex-col gap-1.5">
        {STARTERS.filter(([, t]) => !existing.has(t)).map(([th, t]) => (
          <li key={t} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-300">{t}</span>
            <button className="shrink-0 text-indigo-600 hover:underline dark:text-indigo-300" onClick={(e) => add(e as unknown as FormEvent, t, th)}>Ajouter</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
