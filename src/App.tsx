import { useEffect, useState } from 'react'
import { isSupabaseConfigured } from './lib/supabase'

export default function App() {
  const [dark, setDark] = useState(
    () => localStorage.getItem('theme') === 'dark',
  )

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-10">
        <h1 className="text-3xl font-semibold">Business Project</h1>
        <p className="text-slate-600 dark:text-slate-300">
          Le projet démarre correctement.
        </p>
        <p
          className={
            isSupabaseConfigured
              ? 'text-emerald-600'
              : 'text-amber-600 dark:text-amber-400'
          }
        >
          Supabase : {isSupabaseConfigured ? 'configuré' : 'pas encore configuré'}
        </p>
        <button
          onClick={() => setDark(!dark)}
          className="w-fit rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-500"
        >
          Mode {dark ? 'clair' : 'sombre'}
        </button>
      </main>
    </div>
  )
}
