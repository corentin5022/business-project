import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { useAuth } from '../auth/AuthProvider'
import { forgetInvite, pendingInvite } from '../../lib/invite'

const input =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800'
const button =
  'rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-60'

// Écran affiché quand le membre n'a pas encore d'espace : rejoindre avec un code, ou en créer un.
export default function OnboardingPage() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const [invite] = useState(pendingInvite)
  const [code, setCode] = useState(invite)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setError(null)
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) setError(frenchError(error.message))
    else await qc.invalidateQueries({ queryKey: ['workspace', session?.user.id] })
  }

  const join = (e: FormEvent) => {
    e.preventDefault()
    forgetInvite() // réussi ou refusé, le code reste affiché à l'écran
    run(() => supabase.rpc('join_workspace', { p_code: code }))
  }
  const create = (e: FormEvent) => {
    e.preventDefault()
    run(() => supabase.rpc('create_workspace', { p_name: name }))
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex w-full max-w-md flex-col gap-4">
        <h1 className="text-2xl font-semibold">Bienvenue 👋</h1>
        <form onSubmit={join} className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
          <h2 className="font-medium">Rejoindre l'espace de mon équipe</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{invite ? 'Ton code d’invitation est déjà rempli : appuie sur « Rejoindre ».' : 'Demande le code d’invitation à un membre de l’équipe.'}</p>
          <input className={input + ' uppercase tracking-widest'} placeholder="CODE D'INVITATION" required
            value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={button} disabled={busy}>Rejoindre</button>
        </form>
        <form onSubmit={create} className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
          <h2 className="font-medium">Ou créer un nouvel espace</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Une seule personne du groupe doit le faire, puis partager le code.</p>
          <input className={input} placeholder="Nom de l'espace (ex. Groupe BP)" required
            value={name} onChange={(e) => setName(e.target.value)} />
          <button className={button} disabled={busy}>Créer l'espace</button>
        </form>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className="text-sm text-slate-500 hover:underline" onClick={() => supabase.auth.signOut()}>
          Se déconnecter
        </button>
      </div>
    </div>
  )
}
