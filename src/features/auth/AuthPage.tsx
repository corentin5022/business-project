import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { cleanResetCode, confirmPasswordReset, requestPasswordReset } from '../../lib/passwordReset'
import { useAuth } from './AuthProvider'
import { Bell, ListChecks, MessageSquare } from 'lucide-react'
import { Logo } from '../../components/ui'
import { inputCls, primaryBtn } from '../../lib/ui'
import { pendingInvite } from '../../lib/invite'

const input = inputCls + ' py-2.5'

export default function AuthPage() {
  const { session } = useAuth()
  const [invited] = useState(() => !!pendingInvite())
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>(invited ? 'signup' : 'login')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [info, setInfo] = useState<string | null>(null)

  if (session) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setBusy(true)
    if (mode === 'forgot') {
      try { await requestPasswordReset(email.trim()); setMode('reset'); setInfo('Si un compte existe avec cet e-mail, un code à 8 chiffres vient d’être envoyé (pense à regarder les indésirables).') }
      catch (err) { setError((err as Error).message) }
      setBusy(false); return
    }
    if (mode === 'reset') {
      try {
        await confirmPasswordReset(email.trim(), code, password)
        const r = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (r.error) { setMode('login'); setInfo('Mot de passe changé. Connecte-toi avec le nouveau.') }
      } catch (err) { setError((err as Error).message) }
      setBusy(false); return
    }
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
    <div className="grid min-h-screen bg-white text-slate-900 md:grid-cols-2 dark:bg-slate-900 dark:text-slate-100">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-600 to-violet-600 p-12 text-white md:flex">
        <div className="flex items-center gap-3"><Logo size={40} /><span className="text-lg font-bold">Business Project</span></div>
        <div>
          <h2 className="max-w-md text-4xl font-bold leading-tight">Le projet de l'équipe, au même endroit.</h2>
          <ul className="mt-8 flex flex-col gap-4 text-indigo-100">
            <li className="flex items-center gap-3"><ListChecks size={20} />Tâches, deadlines et Gantt toujours à jour</li>
            <li className="flex items-center gap-3"><MessageSquare size={20} />Chat, notes et fichiers sans quitter l'appli</li>
            <li className="flex items-center gap-3"><Bell size={20} />Des rappels avant que ça devienne urgent</li>
          </ul>
        </div>
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <p className="text-sm text-indigo-200">Ensemble, du 4 janvier à la soutenance du 17 février 2027.</p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-3">
          <div className="mb-2 flex items-center gap-3 md:hidden"><Logo size={36} /><span className="text-lg font-bold">Business Project</span></div>
          <h1 className="text-2xl font-bold">{mode === 'login' ? 'Bon retour 👋' : mode === 'signup' ? 'Rejoins l’équipe' : mode === 'forgot' ? 'Mot de passe oublié' : 'Nouveau mot de passe'}</h1>
          <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">
            {mode === 'login' ? 'Connecte-toi pour retrouver ton équipe.' : mode === 'signup' ? 'Crée ton compte.' : mode === 'forgot' ? 'Indique ton e-mail : on t’envoie un code à 8 chiffres.' : 'Saisis le code reçu par e-mail et choisis un nouveau mot de passe.'}
          </p>

          {invited && (mode === 'signup' || mode === 'login') && (
            <p className="rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
              Ton équipe t’a invité 🎉 {mode === 'signup' ? 'Crée ton compte : le code sera déjà rempli ensuite. Déjà un compte ? Le bouton pour te connecter est en bas.' : 'Connecte-toi : le code sera déjà rempli ensuite.'}
            </p>
          )}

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
          {mode === 'reset' && (
            <input className={input + ' text-center font-mono tracking-widest'} inputMode="numeric" autoComplete="one-time-code"
              placeholder="Code à 8 chiffres" required value={code} aria-label="Code reçu par e-mail"
              onChange={(e) => setCode(cleanResetCode(e.target.value))} />
          )}
          {mode !== 'forgot' && (
            <input className={input} type="password" placeholder={mode === 'reset' ? 'Nouveau mot de passe (6 caractères min.)' : 'Mot de passe (6 caractères min.)'} required
              minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
          {mode === 'login' && (
            <button type="button" className="-mt-1 self-end text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-300"
              onClick={() => { setMode('forgot'); setError(null); setInfo(null) }}>Mot de passe oublié ?</button>
          )}

          {info && <p role="status" className="rounded-lg bg-emerald-50 p-2.5 text-sm text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">{info}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/15 dark:text-red-300">{error}</p>}

          <button disabled={busy} className={primaryBtn + ' mt-1 py-2.5'}>
            {busy ? '…' : mode === 'login' ? 'Se connecter' : mode === 'signup' ? "S'inscrire" : mode === 'forgot' ? 'Envoyer le code' : 'Changer le mot de passe'}
          </button>
          <button type="button" className="mt-1 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-300"
            onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null); setInfo(null) }}>
            {mode === 'login' ? "Pas encore de compte ? S'inscrire" : mode === 'signup' ? 'Déjà un compte ? Se connecter' : '← Retour à la connexion'}
          </button>
        </form>
      </main>
    </div>
  )
}
