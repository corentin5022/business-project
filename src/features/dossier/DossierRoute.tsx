import { Navigate } from 'react-router-dom'
import { useProjects } from '../../hooks/useProjects'
import type { WorkspaceInfo } from '../../hooks/useData'
import { bpProject } from '../../lib/nav'
import DossierPage from './DossierPage'

// L'adresse /dossier mène au projet « Business Project » ; la page seule ne sert que s'il n'existe pas.
export default function DossierRoute({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: projects, isLoading } = useProjects(info.workspace.id, { all: true })
  if (isLoading) return <p role="status" className="text-sm text-slate-400">Chargement…</p>
  const bp = bpProject(projects ?? [])
  return bp ? <Navigate to={`/projets/${bp.id}?onglet=dossier`} replace /> : <DossierPage info={info} />
}
