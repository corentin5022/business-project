import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  CalendarDays, CheckSquare, ChevronDown, FolderOpen, House, LogOut, Menu, MessageSquare, Moon, Plus, Search, Sun, UserCircle, Users, X, CircleHelp, BookCheck, MoreHorizontal,
} from 'lucide-react'
import { bpProject, isOn, SECTIONS, sectionTabs, type Tab } from '../../lib/nav'
import { supabase } from '../../lib/supabase'
import { useTheme } from '../../hooks/useTheme'
import { useOnline } from '../../hooks/useOnline'
import { useProfile, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects, useTasks } from '../../hooks/useProjects'
import { useRealtimeSync } from '../../hooks/useRealtime'
import { lazyRetry } from '../../lib/lazyRetry'
import NotificationBell from './NotificationBell'
import { useNotificationListener } from '../../hooks/useNotifications'
import Avatar from './Avatar'
import { useUnread } from '../../hooks/useChat'
import { useSectionUnread } from '../../hooks/useSectionUnread'
import { countFor, sumFor } from '../../lib/badges'
import Badge from './Badge'
import { FreshContext } from '../Fresh'
import { setAppBadge } from '../../lib/appBadge'
import { pendingShare } from '../../lib/share'
import { Logo, Ring } from '../ui'
import InstallBanner from '../InstallBanner'
import ErrorBoundary from '../ErrorBoundary'
import WriteErrorToast from '../WriteErrorToast'
import WelcomeTour from '../../features/workspace/WelcomeTour'
import { projectStats } from '../../lib/health'
import { goTarget, isTyping } from '../../lib/shortcuts'

const ProjectFormModal = lazyRetry(() => import('../../features/projects/ProjectFormModal'))
const ProjectActionsModal = lazyRetry(() => import('../../features/projects/ProjectActionsModal'))
const ShortcutsHelp = lazyRetry(() => import('../../features/workspace/ShortcutsHelp'))
const QuickAddTask = lazyRetry(() => import('../../features/tasks/QuickAddTask'))

const navCls = ({ isActive }: { isActive: boolean }) =>
  'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ' +
  (isActive
    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100')
const iconBtn = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white'

export default function AppShell({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { dark, toggle } = useTheme()
  const online = useOnline()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: everyProject = [] } = useProjects(info.workspace.id, { all: true })
  const archived = everyProject.filter((p) => p.archived_at)
  const [managed, setManaged] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const { data: tasks = [] } = useTasks()
  const [creating, setCreating] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [quickAdd, setQuickAdd] = useState(false)
  const location = useLocation()
  useEffect(() => { setMenuOpen(false) }, [location.pathname, location.search])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  const searchRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const { data: unread } = useUnread()
  const unreadTotal = [...(unread?.values() ?? [])].reduce((a, b) => a + b, 0)
  const stats = useMemo(() => new Map(projects.map((p) => [p.id, projectStats(p, tasks.filter((t) => t.project_id === p.id))])), [projects, tasks])
  // Ctrl+K / ⌘K : va dans le champ de recherche
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // Raccourcis : « g » puis une lettre = aller à une page ; « ? » = la liste
  useEffect(() => {
    let armed = 0
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector('[role=dialog]')) return
      if (e.key === '?') { e.preventDefault(); setShortcutsOpen(true); return }
      if (armed && Date.now() - armed < 1500) {
        armed = 0
        const to = goTarget(e.key)
        if (to) { e.preventDefault(); navigate(to) }
        return
      }
      if (e.key === 'n') { e.preventDefault(); setQuickAdd(true); return }
      armed = e.key === 'g' ? Date.now() : 0
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])
  useRealtimeSync()
  useNotificationListener()
  // Pastilles rouges : messages non lus (chat) + nouveautés des autres sections
  const { counts, fresh } = useSectionUnread(location.pathname)
  const news = counts ?? new Map<string, number>()
  const count = (to: string) => countFor(to, news, unreadTotal)
  const sum = (pages: { to: string }[]) => sumFor(pages, news, unreadTotal)
  const menuRest = sum([...SECTIONS.calendrier, ...SECTIONS.fichiers, ...SECTIONS.equipe])
  const total = menuRest + sum([...SECTIONS.accueil, ...SECTIONS.chat]) + count('/mes-taches')
  const counted = !!unread && !!counts // ne pas effacer le chiffre de l'icône avant d'avoir compté
  useEffect(() => { if (counted) setAppBadge(total) }, [counted, total])
  useEffect(() => () => setAppBadge(0), []) // déconnexion
  // Contenu partagé avant d'être connecté : on amène jusqu'à la zone de publication.
  useEffect(() => { if (pendingShare()) navigate('/actualite') }, [navigate])

  const tabs = sectionTabs(location.pathname)
  const entry = (section: Tab[], label: string, Icon: typeof House) => {
    const active = section.some((t) => isOn(location.pathname, t.to))
    return <Link to={section[0].to} className={navCls({ isActive: active })} aria-current={active ? 'page' : undefined}><Icon size={17} />{label}<Badge n={sum(section)} className="ml-auto" /></Link>
  }

  const sidebarContent = (
    <>
      <div className="mb-4 flex items-center gap-2.5 px-1">
        <Logo size={30} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold leading-tight">{info.workspace.name}</p>
          <p className="text-[11px] leading-tight text-slate-400">Business Project</p>
        </div>
        <button onClick={() => setMenuOpen(false)} aria-label="Fermer le menu" className={iconBtn}><X size={18} /></button>
      </div>

      <button onClick={() => { setMenuOpen(false); setQuickAdd(true) }} className="mb-2 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-white/20 dark:text-slate-300"><Plus size={16} />Nouvelle tâche<kbd className="ml-auto rounded border border-slate-200 px-1 text-[10px] font-medium text-slate-400 dark:border-white/15">N</kbd></button>
      <nav className="flex flex-col gap-0.5" aria-label="Navigation principale">
        {entry(SECTIONS.accueil, 'Accueil', House)}
        <NavLink to="/mes-taches" className={navCls}><CheckSquare size={17} />Mes tâches<Badge n={count('/mes-taches')} className="ml-auto" /></NavLink>
        {entry(SECTIONS.calendrier, 'Calendrier', CalendarDays)}
        {entry(SECTIONS.chat, 'Chat', MessageSquare)}
        {entry(SECTIONS.fichiers, 'Fichiers', FolderOpen)}
        {!bpProject(everyProject) && <NavLink to="/dossier" className={navCls}><BookCheck size={17} />Dossier BP</NavLink>}
      </nav>

      <div className="mb-1 mt-5 flex items-center justify-between px-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Projets</p>
        <button onClick={() => { setMenuOpen(false); setCreating(true) }} aria-label="Nouveau projet" title="Nouveau projet" className="-mr-1 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"><Plus size={16} /></button>
      </div>
      <nav className="flex flex-col gap-0.5" aria-label="Projets">
        {projects.map((p) => {
          const s = stats.get(p.id)
          return (
            <div key={p.id} className="group relative flex items-center">
            <NavLink to={`/projets/${p.id}`} className={(a) => navCls(a) + ' min-w-0 flex-1 pr-8'}>
              <span className="flex h-[17px] w-[17px] items-center justify-center"><Ring pct={s?.pct ?? 0} color={p.color} size={16} /></span>
              <span className="truncate">{p.name}</span>
              {s && s.overdue > 0 && <span title={`${s.overdue} en retard`} className="tnum ml-auto rounded-full bg-red-100 px-1.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">{s.overdue}</span>}
            </NavLink>
            <button type="button" onClick={() => { setMenuOpen(false); setManaged(p.id) }} aria-label={`Archiver ou supprimer ${p.name}`} title="Archiver ou supprimer" className="absolute right-1 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100 dark:hover:bg-white/10 dark:hover:text-white"><MoreHorizontal size={15} /></button>
            </div>
          )
        })}
        {projects.length === 0 && <p className="px-2.5 text-sm text-slate-400">Aucun projet.</p>}
        {archived.length > 0 && (
          <>
            <button type="button" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)} className="px-2.5 py-1 text-left text-xs text-slate-400 hover:underline">📦 Archivés ({archived.length})</button>
            {showArchived && archived.map((p) => <NavLink key={p.id} to={`/projets/${p.id}`} className={(a) => navCls(a) + ' opacity-70'}><span className="truncate">{p.name}</span></NavLink>)}
          </>
        )}
      </nav>

      <div className="mt-auto flex flex-col gap-0.5 border-t border-slate-200 pt-3 dark:border-white/10">
        {entry(SECTIONS.equipe, 'Équipe', Users)}
        <NavLink to="/profil" className={navCls}><UserCircle size={17} />Mon profil</NavLink>
        <NavLink to="/aide" className={navCls}><CircleHelp size={17} />Aide</NavLink>
        <div className="mt-2 flex items-center gap-2 rounded-lg px-1.5 py-1">
          <Avatar profile={profile} size={30} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{profile?.first_name} {profile?.last_name}</span>
          <button onClick={toggle} aria-label={`Mode ${dark ? 'clair' : 'sombre'}`} title={`Mode ${dark ? 'clair' : 'sombre'}`} className={iconBtn}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
          <button onClick={() => supabase.auth.signOut()} aria-label="Se déconnecter" title="Se déconnecter" className={iconBtn}><LogOut size={16} /></button>
        </div>
      </div>
    </>
  )

  const tab = ({ isActive }: { isActive: boolean }) =>
    'relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ' + (isActive ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400')

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      {menuOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-black/50" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
          <aside onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMenuOpen(false) }} className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-3 shadow-xl dark:bg-slate-950" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            {sidebarContent}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre du haut : le logo ouvre le menu */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur md:px-5 dark:border-white/10 dark:bg-slate-900/90" style={{ boxSizing: 'content-box', paddingTop: 'env(safe-area-inset-top)' }}>
          <button onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu" aria-expanded={menuOpen} title="Ouvrir le menu" className="-ml-1 flex min-w-0 items-center gap-2.5 rounded-lg p-1 text-left hover:bg-slate-100 dark:hover:bg-white/10">
            <span className="relative shrink-0">
              <Logo size={30} />
              <Badge n={total} className="absolute -right-2 -top-1.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold leading-tight">{info.workspace.name}</span>
              <span className="block text-[11px] leading-tight text-slate-400">Business Project</span>
            </span>
            <ChevronDown size={14} className="shrink-0 text-slate-400" />
          </button>
          <span className="flex-1" />
          <form role="search" className="relative hidden w-64 md:block" onSubmit={(e) => { e.preventDefault(); const q = search.trim(); if (q) navigate(`/recherche?q=${encodeURIComponent(q)}`) }}>
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input ref={searchRef} type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Rechercher" placeholder="Rechercher…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-14 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-white/5 dark:focus:bg-slate-800" />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 px-1 text-[10px] font-medium text-slate-400 dark:border-white/15">Ctrl K</kbd>
          </form>
          <button onClick={() => setQuickAdd(true)} title="Nouvelle tâche (touche N)" className="hidden items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600 md:flex dark:border-white/20 dark:text-slate-300"><Plus size={16} />Tâche</button>
          <NavLink to="/recherche" aria-label="Recherche" className={iconBtn + ' md:hidden'}><Search size={18} /></NavLink>
          <NotificationBell />
        </header>
        {!online && (
          <div role="alert" className="bg-red-600 px-4 py-2 text-center text-sm text-white">
            Connexion internet perdue. L'appli a besoin d'internet : elle reprendra dès le retour du réseau.
          </div>
        )}
        {tabs && (
          <nav aria-label="Onglets" className="flex h-11 shrink-0 gap-1 overflow-x-auto border-b border-slate-200 px-3 md:px-7 dark:border-white/10">
            {tabs.map((t) => (
              <NavLink key={t.to} to={t.to} end={t.to === '/'}
                className={({ isActive }) => 'relative flex shrink-0 items-center px-3 text-sm font-medium after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full ' + (isActive ? 'text-indigo-700 after:bg-indigo-600 dark:text-indigo-200 dark:after:bg-indigo-400' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100')}>
                {t.label}<Badge n={count(t.to)} className="ml-1.5" />
              </NavLink>
            ))}
          </nav>
        )}
        <main className="min-w-0 flex-1 p-4 md:p-8" style={{ paddingBottom: 'calc(var(--bottom-bar) + 1rem)' }}>{!location.pathname.startsWith('/chat') && <InstallBanner />}<ErrorBoundary key={location.pathname}><Suspense fallback={<p className="text-sm text-slate-400" role="status">Chargement…</p>}><FreshContext.Provider value={fresh}><Outlet /></FreshContext.Provider></Suspense></ErrorBoundary></main>
      </div>

      {/* Barre du bas sur téléphone */}
      <nav aria-label="Navigation rapide" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur md:hidden dark:border-white/10 dark:bg-slate-900/95" style={{ height: 'var(--bottom-bar)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <NavLink to="/" end className={tab}><span className="relative"><House size={21} /><Badge n={sum(SECTIONS.accueil)} className="absolute -right-2.5 -top-1.5" /></span>Accueil</NavLink>
        <NavLink to="/mes-taches" className={tab}><span className="relative"><CheckSquare size={21} /><Badge n={count('/mes-taches')} className="absolute -right-2.5 -top-1.5" /></span>Tâches</NavLink>
        <NavLink to="/chat" className={tab}>
          <span className="relative"><MessageSquare size={21} /><Badge n={sum(SECTIONS.chat)} className="absolute -right-2.5 -top-1.5" /></span>Chat
        </NavLink>
        <button onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu (bas de l’écran)" aria-expanded={menuOpen} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400"><span className="relative"><Menu size={21} /><Badge n={menuRest} className="absolute -right-2.5 -top-1.5" /></span>Menu</button>
      </nav>

      <WriteErrorToast />
      <WelcomeTour />
      <Suspense fallback={null}>
      {(() => {
        const p = everyProject.find((x) => x.id === managed)
        return p ? <ProjectActionsModal key={p.id} project={p} isAdmin={info.role === 'admin'} onClose={() => setManaged(null)} /> : null
      })()}
      {shortcutsOpen && <ShortcutsHelp onClose={() => setShortcutsOpen(false)} />}
      {quickAdd && <QuickAddTask projects={projects} defaultProject={location.pathname.match(/^\/projets\/([^/]+)/)?.[1]} onClose={() => setQuickAdd(false)} />}

      {creating && (
        <ProjectFormModal workspaceId={info.workspace.id} onClose={() => setCreating(false)}
          onSaved={(id) => navigate(`/projets/${id}`)} />
      )}
      </Suspense>
    </div>
  )
}
