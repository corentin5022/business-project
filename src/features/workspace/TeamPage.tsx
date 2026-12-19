import { useState } from 'react'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import Avatar from '../../components/layout/Avatar'

export default function TeamPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: members } = useMembers(info.workspace.id)
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(info.workspace.invite_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Équipe</h1>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
        <h2 className="font-medium">Inviter un membre</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Donne ce code : la personne crée son compte, puis le saisit pour rejoindre l'espace.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <code data-testid="invite-code" className="rounded-lg bg-slate-100 px-4 py-2 text-lg tracking-widest dark:bg-slate-900">
            {info.workspace.invite_code}
          </code>
          <button onClick={copy} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-500">
            {copied ? 'Copié ✓' : 'Copier'}
          </button>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="font-medium">Membres ({members?.length ?? 0})</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {members?.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm dark:bg-slate-800">
              <Avatar profile={m.profiles} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.profiles?.first_name} {m.profiles?.last_name}</p>
                <p className="truncate text-sm text-slate-500 dark:text-slate-400">{m.profiles?.email}</p>
              </div>
              {m.role === 'admin' && (
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">admin</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
