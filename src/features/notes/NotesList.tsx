import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { timeAgo } from '../../lib/dates'
import type { NoteRow, Profile } from '../../lib/types'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'
import { NewTag } from '../../components/Fresh'

const MeetingModal = lazy(() => import('./MeetingModal')) // chargé seulement à l'ouverture

// Cartes de notes + bouton « Nouvelle note » (pour un projet, ou « Général » si projectId = null).
export default function NotesList({ workspaceId, projectId, notes, people, meeting }: {
  workspaceId: string
  projectId: string | null
  notes: NoteRow[]
  people: Map<string, Profile>
  /** affiche aussi le bouton « Compte rendu de réunion » */
  meeting?: boolean
}) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [minutes, setMinutes] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setBusy(true); setError(null)
    const { data, error } = await supabase.from('notes')
      .insert({ workspace_id: workspaceId, project_id: projectId, title: 'Sans titre', created_by: session!.user.id })
      .select('id').single()
    setBusy(false)
    if (error) return setError(frenchError(error.message))
    navigate(`/notes/${data.id}`)
  }

  return (
    <div>
      <button className={primaryBtn + ' !px-3 !py-1.5 text-sm'} onClick={create} disabled={busy}>+ Nouvelle note</button>
      {meeting && <button className={ghostBtn + ' ml-2 !px-3 !py-1.5'} onClick={() => setMinutes(true)}>📋 Compte rendu de réunion</button>}
      {minutes && <Suspense fallback={null}><MeetingModal workspaceId={workspaceId} projectId={projectId} people={people} onClose={() => setMinutes(false)} /></Suspense>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {notes.length === 0 && <p className="mt-3 text-sm text-slate-400">Aucune note pour l'instant.</p>}
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {notes.map((n) => {
          const who = (n.updated_by && people.get(n.updated_by)?.first_name) || (n.created_by && people.get(n.created_by)?.first_name) || 'Quelqu’un'
          return (
            <li key={n.id}>
              <Link to={`/notes/${n.id}`} className="block h-full rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800">
                <p className="flex items-center font-medium"><span className="truncate">📝 {n.title}</span><NewTag section="notes" at={n.updated_at} by={n.updated_by ?? n.created_by} /></p>
                <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{n.text_content.trim() || 'Note vide'}</p>
                <p className="mt-2 text-xs text-slate-400">Modifiée par {who} · {timeAgo(n.updated_at)}</p>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
