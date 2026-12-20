import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { isSupabaseConfigured } from './lib/supabase'
import { AuthProvider, useAuth } from './features/auth/AuthProvider'
import AuthPage from './features/auth/AuthPage'
import OnboardingPage from './features/workspace/OnboardingPage'
import HomePage from './features/workspace/HomePage'
import TeamPage from './features/workspace/TeamPage'
import ActivityPage from './features/workspace/ActivityPage'
import ProfilePage from './features/profile/ProfilePage'
import ProjectPage from './features/projects/ProjectPage'
import MyTasksPage from './features/tasks/MyTasksPage'
import CalendarPage from './features/tasks/CalendarPage'
import GanttPage from './features/gantt/GanttPage'
import ChatPage from './features/chat/ChatPage'
import FilesPage from './features/files/FilesPage'
import NotesPage from './features/notes/NotesPage'
import SearchPage from './features/search/SearchPage'
import NotePage from './features/notes/NotePage'
import NotificationsPage from './features/notifications/NotificationsPage'
import PreferencesPage from './features/notifications/PreferencesPage'
import AppShell from './components/layout/AppShell'
import { useWorkspace } from './hooks/useData'
import { useTheme } from './hooks/useTheme'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 10_000 } } })

function Splash({ text }: { text: string }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500 dark:bg-slate-900">{text}</div>
}

// Protège l'appli : connexion obligatoire, puis espace obligatoire.
function Protected() {
  const { session, loading } = useAuth()
  const { data: info, isLoading, error } = useWorkspace()
  if (loading) return <Splash text="Chargement…" />
  if (!session) return <Navigate to="/login" replace />
  if (isLoading) return <Splash text="Chargement…" />
  if (error) return <Splash text="Impossible de joindre le serveur. Vérifie ta connexion internet." />
  if (!info) return <OnboardingPage />
  return (
    <Routes>
      <Route element={<AppShell info={info} />}>
        <Route index element={<HomePage info={info} />} />
        <Route path="equipe" element={<TeamPage info={info} />} />
        <Route path="actualite" element={<ActivityPage info={info} />} />
        <Route path="mes-taches" element={<MyTasksPage info={info} />} />
        <Route path="calendrier" element={<CalendarPage info={info} />} />
        <Route path="gantt" element={<GanttPage info={info} />} />
        <Route path="fichiers" element={<FilesPage info={info} />} />
        <Route path="recherche" element={<SearchPage info={info} />} />
        <Route path="notes" element={<NotesPage info={info} />} />
        <Route path="notes/:noteId" element={<NotePage info={info} />} />
        <Route path="chat" element={<ChatPage info={info} />} />
        <Route path="chat/:channelId" element={<ChatPage info={info} />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="notifications/preferences" element={<PreferencesPage />} />
        <Route path="projets/:projectId" element={<ProjectPage info={info} />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  useTheme() // applique le thème dès le démarrage, même sur l'écran de connexion
  if (!isSupabaseConfigured)
    return <Splash text="Supabase n'est pas configuré : vérifie le fichier .env" />
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HashRouter>
          <Routes>
            <Route path="/login" element={<AuthPage />} />
            <Route path="/*" element={<Protected />} />
          </Routes>
        </HashRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
