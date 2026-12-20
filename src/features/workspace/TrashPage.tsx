import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, FolderKanban, ListChecks, RotateCcw } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { ghostBtn } from '../../lib/ui'
import { useTrash, type TrashItem } from '../../hooks/useExtras'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import { Empty, PageHeader } from '../../components/ui'
import { timeAgo } from '../../lib/dates'

const KIND: Record<TrashItem['kind'], { label: string; icon: typeof FileText }> = {
  task: { label: 'Tâche', icon: ListChecks },
  note: { label: 'Note', icon: FileText },
  project: { label: 'Projet', icon: FolderKanban },
}
const DAYS = 30

// Corbeille : ce qui a été supprimé reste 30 jours et peut être restauré.
export default function TrashPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const qc = useQueryClient()
  const { data: items = [] } = useTrash(info.workspace.id)
  const { data: members } = useMembers(info.workspace.id)
  const names = useMemo(() => new Map((members ?? []).map((m) => [m.user_id, m.profiles?.first_name ?? ''])), [members])
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function restore(i: TrashItem) {
    setBusy(i.id); setMessage(null)
    const { error } = await supabase.rpc('restore_trash', { p_id: i.id })
    setBusy(null)
    if (error) return setMessage({ ok: false, text: frenchError(error.message) })
    setMessage({ ok: true, text: `« ${i.label} » est restauré${i.kind === 'project' ? ' (les messages de son canal ne sont pas récupérables)' : ''}.` })
    await qc.invalidateQueries({ predicate: (q) => !['profile', 'workspace', 'members'].includes(String(q.queryKey[0])) })
  }
  async function purge(i: TrashItem) {
    if (!confirm(`Supprimer « ${i.label} » pour de bon ? Cette action est définitive.`)) return
    const { error } = await supabase.rpc('purge_trash_item', { p_id: i.id })
    if (error) return setMessage({ ok: false, text: frenchError(error.message) })
    qc.invalidateQueries({ queryKey: ['trash'] })
  }
  const daysLeft = (iso: string) => Math.max(0, DAYS - Math.floor((Date.now() - new Date(iso).getTime()) / 864e5))

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Corbeille" subtitle={`Les tâches, notes et projets supprimés restent ${DAYS} jours ici. Tu vois ce que tu as supprimé${info.role === 'admin' ? ', et les administrateurs voient tout' : ''}.`} />
      {message && <p role={message.ok ? 'status' : 'alert'} className={'mb-3 rounded-lg p-3 text-sm ' + (message.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300')}>{message.text}</p>}
      {items.length === 0 && <div className="card"><Empty>La corbeille est vide.</Empty></div>}
      <ul className="flex flex-col gap-2">
        {items.map((i) => {
          const K = KIND[i.kind]
          return (
            <li key={i.id} className="card flex items-center gap-3 p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"><K.icon size={18} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.label}</p>
                <p className="text-xs text-slate-500">{K.label} · supprimé{i.deleted_by && names.get(i.deleted_by) ? ` par ${names.get(i.deleted_by)}` : ''} {timeAgo(i.deleted_at)} · encore {daysLeft(i.deleted_at)} j</p>
              </div>
              <button className={ghostBtn + ' !px-2.5 !py-1.5'} disabled={busy === i.id} onClick={() => restore(i)}><RotateCcw size={14} /> Restaurer</button>
              <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => purge(i)}>Supprimer pour de bon</button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
