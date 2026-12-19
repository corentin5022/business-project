import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { useProfile, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useNote, useNotes } from '../../hooks/useNotes'
import { ghostBtn } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'
import NoteEditor from './NoteEditor'

const LABEL = { saved: '✓ Enregistré', dirty: 'Modifications en cours…', saving: 'Enregistrement…', error: '⚠ Non enregistré' } as const

export default function NotePage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { noteId } = useParams()
  const { session } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data: note, isLoading } = useNote(noteId)
  const { data: me } = useProfile()
  const { data: projects = [] } = useProjects(info.workspace.id)
  const { data: list = [] } = useNotes(info.workspace.id)
  const [save, setSave] = useState<{ s: keyof typeof LABEL; err?: string }>({ s: 'saved' })
  const [title, setTitle] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Le titre suit les modifications d'un collègue, sauf pendant qu'on le tape.
  const remoteTitle = list.find((n) => n.id === noteId)?.title
  useEffect(() => { if (!focused && remoteTitle !== undefined) setTitle(remoteTitle) }, [remoteTitle, focused])
  useEffect(() => { if (note && title === null) setTitle(note.title) }, [note, title])

  const project = useMemo(() => projects.find((p) => p.id === note?.project_id), [projects, note])

  if (isLoading) return <p>Chargement…</p>
  if (!note) return <p>Note introuvable. <Link className="text-indigo-600 underline" to="/notes">Retour aux notes</Link></p>

  async function saveTitle(v: string) {
    const t = v.trim() || 'Sans titre'
    setTitle(t)
    const { error } = await supabase.from('notes').update({ title: t.slice(0, 200) }).eq('id', note!.id)
    if (error) setError(frenchError(error.message))
    else qc.invalidateQueries({ queryKey: ['notes'] })
  }

  async function remove() {
    if (!confirm('Supprimer cette note pour toute l\'équipe ?')) return
    const { error } = await supabase.from('notes').delete().eq('id', note!.id)
    if (error) return setError(frenchError(error.message))
    await qc.invalidateQueries({ queryKey: ['notes'] })
    navigate(project ? `/projets/${project.id}?onglet=notes` : '/notes')
  }

  const canDelete = note.created_by === session!.user.id || info.role === 'admin'

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        <Link to="/notes" className="hover:underline">Notes</Link>
        <span>›</span>
        {project ? <Link to={`/projets/${project.id}?onglet=notes`} className="flex items-center gap-1 hover:underline"><span className="h-2.5 w-2.5 rounded-full" style={{ background: project.color }} />{project.name}</Link> : <span>Général</span>}
        <span className={'ml-auto ' + (save.s === 'error' ? 'text-red-600 dark:text-red-400' : '')} role="status" title={save.err}>{LABEL[save.s]}</span>
        {canDelete && <button className={ghostBtn + ' !px-2 !py-1 text-xs !text-red-600'} onClick={remove}>Supprimer</button>}
      </div>
      <input aria-label="Titre de la note" className="mt-2 w-full bg-transparent text-3xl font-semibold outline-none placeholder:text-slate-300"
        placeholder="Titre" value={title ?? note.title} maxLength={200}
        onFocus={() => setFocused(true)} onBlur={(e) => { setFocused(false); void saveTitle(e.target.value) }}
        onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      {save.err && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{save.err}</p>}
      {error && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="mt-3">
        <NoteEditor key={note.id} note={note} me={me} onSaveState={(s, err) => setSave({ s, err })} />
      </div>
    </div>
  )
}
