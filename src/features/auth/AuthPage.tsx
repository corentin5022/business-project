import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { useAuth } from './AuthProvider'

const input =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800'

export default function AuthPage() {
  const { session } = useAuth()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const result =
      mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { data: { first_name: firstName.trim(), last_name: lastName.trim() } },
          })
    setBusy(false)
    if (result.error) setError(frenchError(result.error.message))
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <form
        onSubmit={submit}
        className="flex w-full max-w-sm flex-col gap-3 rounded-2xl bg-white p-6 shadow-lg dark:bg-slate-800"
      >
        <h1 className="text-2xl font-semibold">Business Project</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {mode === 'login' ? 'Connecte-toi pour retrouver ton équipe.' : 'Crée ton compte.'}
        </p>

        {mode === 'signup' && (
          <div className="flex gap-2">
            <input className={input} placeholder="Prénom" required value={firstName}
              onChange={(e) => setFirstName(e.target.value)} />
            <input className={input} placeholder="Nom" required value={lastName}
              onChange={(e) => setLastName(e.target.value)} />
          </div>
        )}
        <input className={input} type="email" placeholder="Email" required autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={input} type="password" placeholder="Mot de passe (6 caractères min.)" required
          minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} />

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <button disabled={busy}
          className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-60">
          {busy ? '…' : mode === 'login' ? 'Se connecter' : "S'inscrire"}
        </button>
        <button type="button" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null) }}>
          {mode === 'login' ? "Pas encore de compte ? S'inscrire" : 'Déjà un compte ? Se connecter'}
        </button>
      </form>
    </div>
  )
}
