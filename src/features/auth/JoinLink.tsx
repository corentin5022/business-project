import { Navigate, useParams } from 'react-router-dom'
import { rememberInvite } from '../../lib/invite'

// Arrivée par un lien d'invitation : on retient le code, puis on reprend le chemin normal.
export default function JoinLink() {
  const { code } = useParams()
  rememberInvite(code ?? '')
  return <Navigate to="/" replace />
}
