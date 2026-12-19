import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useFiles } from '../../hooks/useFiles'
import type { Profile } from '../../lib/types'
import { formatDateTime } from '../../lib/dates'
import FilesPanel from './FilesPanel'
import FileLink from './FileLink'

// Page « Fichiers » : dépôt général + tous les fichiers de l'espace (projets, tâches, chat).
export default function FilesPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const ws = info.workspace.id
  const { data: members } = useMembers(ws)
  const { data: projects = [] } = useProjects(ws)
  const { data: all = [] } = useFiles({ workspaceId: ws })
  const people = useMemo(() => new Map<string, Profile>((members ?? []).flatMap((m) => (m.profiles ? [[m.user_id, m.profiles] as [string, Profile]] : []))), [members])
  const byProject = projects.map((p) => ({ p, files: all.filter((f) => f.project_id === p.id && !f.message_id) })).filter((x) => x.files.length > 0)
  const inChat = all.filter((f) => f.message_id)

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold">Fichiers</h1>
      <p className="mt-1 text-sm text-slate-500">Tout est rangé dans le Google Drive du groupe, dossier « Business Project ».</p>

      <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
        <h2 className="mb-3 font-medium">Général</h2>
        <FilesPanel workspaceId={ws} people={people} isAdmin={info.role === 'admin'} />
      </section>

      {byProject.map(({ p, files }) => (
        <section key={p.id} className="mt-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
          <h2 className="mb-2 flex items-center gap-2 font-medium">
            <span className="h-3 w-3 rounded-full" style={{ background: p.color }} />
            <Link className="hover:underline" to={`/projets/${p.id}?onglet=fichiers`}>{p.name}</Link>
            <span className="text-sm font-normal text-slate-400">{files.length} fichier{files.length > 1 ? 's' : ''}</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {files.slice(0, 5).map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3"><FileLink file={f} />
                <span className="text-xs text-slate-400">{f.uploaded_by ? people.get(f.uploaded_by)?.first_name : ''} · {formatDateTime(f.created_at)}</span></li>
            ))}
          </ul>
          {files.length > 5 && <Link className="mt-2 inline-block text-sm text-indigo-600 hover:underline dark:text-indigo-400" to={`/projets/${p.id}?onglet=fichiers`}>Voir les {files.length} fichiers →</Link>}
        </section>
      ))}

      {inChat.length > 0 && (
        <section className="mt-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-800">
          <h2 className="mb-2 font-medium">Envoyés dans le chat</h2>
          <ul className="flex flex-col gap-2">
            {inChat.slice(0, 20).map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3"><FileLink file={f} />
                <span className="text-xs text-slate-400">{f.uploaded_by ? people.get(f.uploaded_by)?.first_name : ''} · {formatDateTime(f.created_at)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
