import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useNotes } from '../../hooks/useNotes'
import type { Profile } from '../../lib/types'
import { inputCls } from '../../lib/ui'
import NotesList from './NotesList'

// Page « Notes » : toutes les notes de l'espace, rangées par projet.
export default function NotesPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { data: members } = useMembers(ws)
  const { data: projects = [] } = useProjects(ws, { all: true })
  const { data: notes = [], isLoading } = useNotes(ws)
  const [q, setQ] = useState('')
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const needle = q.trim().toLowerCase()
  const shown = needle ? notes.filter((n) => (n.title + ' ' + n.text_content).toLowerCase().includes(needle)) : notes

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold">Notes</h1>
      <p className="mt-1 text-sm text-slate-500">Des pages que toute l'équipe peut écrire en même temps. Enregistrées automatiquement.</p>
      <input className={inputCls + ' mt-4 max-w-sm'} placeholder="Chercher dans les notes…" aria-label="Chercher dans les notes" value={q} onChange={(e) => setQ(e.target.value)} />
      {isLoading && <p className="mt-4 text-slate-400">Chargement…</p>}

      <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
        <h2 className="mb-3 font-medium">Général</h2>
        <NotesList workspaceId={ws} projectId={null} meeting notes={shown.filter((n) => !n.project_id)} people={people} />
      </section>
      {projects.map((p) => (
        <section key={p.id} className="mt-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
          <h2 className="mb-3 flex items-center gap-2 font-medium">
            <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
            <Link className="hover:underline" to={`/projets/${p.id}?onglet=notes`}>{p.name}</Link>
          </h2>
          <NotesList workspaceId={ws} projectId={p.id} notes={shown.filter((n) => n.project_id === p.id)} people={people} />
        </section>
      ))}
    </div>
  )
}
