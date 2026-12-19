import { NavLink, Outlet } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useTheme } from '../../hooks/useTheme'
import { useOnline } from '../../hooks/useOnline'
import { useProfile, type WorkspaceInfo } from '../../hooks/useData'
import Avatar from './Avatar'

const link = ({ isActive }: { isActive: boolean }) =>
  'rounded-lg px-3 py-2 text-sm ' +
  (isActive
    ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')

export default function AppShell({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { dark, toggle } = useTheme()
  const online = useOnline()
  const { data: profile } = useProfile()

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <aside className="flex w-56 shrink-0 flex-col gap-1 border-r border-slate-200 p-3 dark:border-slate-800">
        <div className="mb-3 px-3 pt-1">
          <p className="text-xs uppercase tracking-wide text-slate-400">Espace</p>
          <p className="font-semibold">{info.workspace.name}</p>
        </div>
        <NavLink to="/" end className={link}>Accueil</NavLink>
        <NavLink to="/equipe" className={link}>Équipe</NavLink>
        <NavLink to="/profil" className={link}>Mon profil</NavLink>
        <div className="mt-auto flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-2 px-2">
            <Avatar profile={profile} size={28} />
            <span className="truncate text-sm">{profile?.first_name} {profile?.last_name}</span>
          </div>
          <button onClick={toggle} className="rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            Mode {dark ? 'clair' : 'sombre'}
          </button>
          <button onClick={() => supabase.auth.signOut()} className="rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            Se déconnecter
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {!online && (
          <div role="alert" className="bg-red-600 px-4 py-2 text-center text-sm text-white">
            Connexion internet perdue. L'appli a besoin d'internet : elle reprendra dès le retour du réseau.
          </div>
        )}
        <main className="flex-1 p-8"><Outlet /></main>
      </div>
    </div>
  )
}
