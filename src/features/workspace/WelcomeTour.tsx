import { useEffect, useState } from 'react'
import { CheckSquare, Bell, MessageSquare, Rocket } from 'lucide-react'
import { primaryBtn, ghostBtn } from '../../lib/ui'

const KEY = 'bp-tour-v1'
export const TOUR_EVENT = 'bp-tour'
const seen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }

const STEPS = [
  { icon: Rocket, title: 'Bienvenue dans Business Project',
    text: 'Ici, toute l\'équipe suit le projet au même endroit : les tâches, le calendrier, le chat, les notes et les fichiers. Cette visite dure 30 secondes.' },
  { icon: CheckSquare, title: 'Les tâches',
    text: 'Dans un projet, clique sur « + Tâche », choisis les responsables et une échéance. Chaque responsable coche sa propre part : on voit qui a fait quoi, et quand.' },
  { icon: MessageSquare, title: 'Le chat et les fichiers',
    text: 'Le chat a un canal général et un canal par projet (écris @ pour mentionner quelqu\'un). Les fichiers sont rangés comme dans l\'explorateur Windows, avec un dossier par projet.' },
  { icon: Bell, title: 'Les notifications',
    text: 'La cloche te prévient quand on t\'assigne une tâche ou qu\'une échéance approche. Règle ce que tu reçois dans « Notifications » ; la page « Aide » explique tout si tu as un doute.' },
]

export default function WelcomeTour() {
  const [step, setStep] = useState<number | null>(() => (seen() ? null : 0))
  useEffect(() => {
    const on = () => setStep(0)
    window.addEventListener(TOUR_EVENT, on)
    return () => window.removeEventListener(TOUR_EVENT, on)
  }, [])
  const close = () => { try { localStorage.setItem(KEY, '1') } catch { /* ignoré */ } setStep(null) }
  useEffect(() => {
    if (step === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])
  if (step === null) return null
  const s = STEPS[step]
  const Icon = s.icon
  const last = step === STEPS.length - 1
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={close}>
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"><Icon size={22} /></div>
        <h2 id="tour-title" className="mt-4 text-lg font-semibold">{s.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{s.text}</p>
        <div className="mt-5 flex items-center gap-2">
          <div className="flex gap-1.5" aria-hidden="true">
            {STEPS.map((_, i) => <span key={i} className={'h-1.5 w-5 rounded-full ' + (i === step ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-600')} />)}
          </div>
          <span className="sr-only">Étape {step + 1} sur {STEPS.length}</span>
          <div className="ml-auto flex gap-2">
            {!last && <button className={ghostBtn} onClick={close}>Passer</button>}
            <button className={primaryBtn} autoFocus onClick={() => (last ? close() : setStep(step + 1))}>{last ? 'C\'est parti' : 'Suivant'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
