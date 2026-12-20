import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { useAuth } from '../auth/AuthProvider'

const input =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800'

/** Changer son mot de passe quand on est connecté (on redemande l'ancien pour être sûr que c'est bien la personne). */
export default function PasswordSection() {
  const { session } = useAuth()
  const email = session?.user.email ?? ''
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg(null); setErr(null)
    if (next !== again) return setErr('Les deux nouveaux mots de passe ne sont pas identiques.')
    if (next === current) return setErr('Le nouveau mot de passe doit être différent de l’ancien.')
    setBusy(true)
    const check = await supabase.auth.signInWithPassword({ email, password: current })
    if (check.error) { setBusy(false); return setErr('L’ancien mot de passe est incorrect.') }
    const { error } = await supabase.auth.updateUser({ password: next })
    setBusy(false)
    if (error) return setErr(frenchError(error.message))
    setCurrent(''); setNext(''); setAgain('')
    setMsg('Mot de passe changé ✓')
  }

  return (
    <section className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-700">
      <h2 className="text-lg font-semibold">Mot de passe</h2>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
        <input className={input} type="password" placeholder="Ancien mot de passe" required autoComplete="current-password"
          value={current} onChange={(e) => setCurrent(e.target.value)} />
        <input className={input} type="password" placeholder="Nouveau mot de passe (6 caractères min.)" required minLength={6}
          autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        <input className={input} type="password" placeholder="Nouveau mot de passe, encore une fois" required minLength={6}
          autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        <button disabled={busy} className="w-fit rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-60">
          {busy ? '…' : 'Changer le mot de passe'}
        </button>
        {msg && <p role="status" className="text-sm text-emerald-600">{msg}</p>}
        {err && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{err}</p>}
      </form>
    </section>
  )
}
