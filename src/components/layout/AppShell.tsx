import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useTheme } from '../../hooks/useTheme'
import { useOnline } from '../../hooks/useOnline'
import { useProfile, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useRealtimeSync } from '../../hooks/useRealtime'
import ProjectFormModal from '../../features/projects/ProjectFormModal'
import NotificationBell from './NotificationBell'
import { useNotificationListener } from '../../hooks/useNotifications'
import Avatar from './Avatar'
import { useUnread } from '../../hooks/useChat'

const link = ({ isActive }: { isActive: boolean }) =>
  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm ' +
  (isActive
    ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')
const plain = 'rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'

export default function AppShell({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { dark, toggle } = useTheme()
  const online = useOnline()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const [creating, setCreating] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  useEffect(() => { setMenuOpen(false) }, [location.pathname, location.search])
  const searchRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const { data: unread } = useUnread()
  const unreadTotal = [...(unread?.values() ?? [])].reduce((a, b) => a + b, 0)
  // Ctrl+K / ⌘K : va dans le champ de recherche
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useRealtimeSync()
  useNotificationListener()

  const sidebarContent = (
    <>
        <div className="mb-3 px-3 pt-1">
          <p className="text-xs uppercase tracking-wide text-slate-400">Espace</p>
          <div className="flex items-center justify-between"><p className="font-semibold">{info.workspace.name}</p><NotificationBell /></div>
        </div>
        <form role="search" className="mb-2 px-1" onSubmit={(e) => { e.preventDefault(); const q = search.trim(); if (q) navigate(`/recherche?q=${encodeURIComponent(q)}`) }}>
          <input ref={searchRef} type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Rechercher" placeholder="Rechercher…  Ctrl+K"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800" />
        </form>
        <NavLink to="/" end className={link}>Accueil</NavLink>
        <NavLink to="/mes-taches" className={link}>Mes tâches</NavLink>
        <NavLink to="/calendrier" className={link}>Calendrier</NavLink>
        <NavLink to="/gantt" className={link}>Gantt</NavLink>
        <NavLink to="/notes" className={link}>Notes</NavLink>
        <NavLink to="/fichiers" className={link}>Fichiers</NavLink>
        <NavLink to="/chat" className={link}>
          Chat{unreadTotal > 0 && <span aria-label={`${unreadTotal} messages non lus`} className="ml-auto rounded-full bg-indigo-600 px-1.5 text-xs text-white">{unreadTotal}</span>}
        </NavLink>

        <div className="mt-4 flex items-center justify-between px-3">
          <p className="text-xs uppercase tracking-wide text-slate-400">Projets</p>
          <button onClick={() => setCreating(true)} aria-label="Nouveau projet" className="rounded px-1.5 text-lg leading-none text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700">+</button>
        </div>
        {projects.map((p) => (
          <NavLink key={p.id} to={`/projets/${p.id}`} className={link}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="truncate">{p.name}</span>
          </NavLink>
        ))}
        {projects.length === 0 && <p className="px-3 text-sm text-slate-400">Aucun projet.</p>}

        <div className="mt-4"><NavLink to="/equipe" className={link}>Équipe</NavLink>
          <NavLink to="/profil" className={link}>Mon profil</NavLink></div>

        <div className="mt-auto flex flex-col gap-1 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-2 px-2 pb-1">
            <Avatar profile={profile} size={28} />
            <span className="truncate text-sm">{profile?.first_name} {profile?.last_name}</span>
          </div>
          <button onClick={toggle} className={plain}>Mode {dark ? 'clair' : 'sombre'}</button>
          <button onClick={() => supabase.auth.signOut()} className={plain}>Se déconnecter</button>
        </div>
    </>
  )

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r border-slate-200 p-3 md:flex dark:border-slate-800">
        {sidebarContent}
      </aside>
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/50" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
          <nav className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto bg-slate-50 p-3 shadow-xl dark:bg-slate-900" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
            <button onClick={() => setMenuOpen(false)} aria-label="Fermer le menu" className="mb-1 self-end rounded-lg px-3 py-1 text-xl hover:bg-slate-200 dark:hover:bg-slate-800">✕</button>
            {sidebarContent}
          </nav>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre du haut sur téléphone */}
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-slate-50/95 px-3 py-2 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
          <button onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu" aria-expanded={menuOpen} className="rounded-lg px-3 py-2 text-xl leading-none hover:bg-slate-200 dark:hover:bg-slate-800">☰</button>
          <span className="flex-1 truncate font-semibold">{info.workspace.name}</span>
          <NavLink to="/recherche" aria-label="Recherche" className="rounded-lg px-3 py-2 text-lg leading-none hover:bg-slate-200 dark:hover:bg-slate-800">🔍</NavLink>
          <NotificationBell />
        </header>
        {!online && (
          <div role="alert" className="bg-red-600 px-4 py-2 text-center text-sm text-white">
            Connexion internet perdue. L'appli a besoin d'internet : elle reprendra dès le retour du réseau.
          </div>
        )}
        <main className="min-w-0 flex-1 p-4 md:p-8"><Outlet /></main>
      </div>
      {creating && (
        <ProjectFormModal workspaceId={info.workspace.id} onClose={() => setCreating(false)}
          onSaved={(id) => navigate(`/projets/${id}`)} />
      )}
    </div>
  )
}
