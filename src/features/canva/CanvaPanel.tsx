import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { canvaEmbedUrl, parseCanvaLink } from '../../lib/canva'
import { useCanvaLinks } from '../../hooks/useCanva'
import type { Task } from '../../lib/types'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'

// Galerie de designs Canva : d'un projet (avec choix de la tâche liée) ou d'une seule tâche (compact).
export default function CanvaPanel({ workspaceId, projectId, taskId, tasks = [], isAdmin, compact }: {
  workspaceId: string
  projectId: string
  taskId?: string
  tasks?: Task[]
  isAdmin: boolean
  compact?: boolean
}) {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: links = [], isLoading } = useCanvaLinks(taskId ? { taskId } : { projectId })
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['canva'] })

  async function add(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const parsed = parseCanvaLink(url)
    if ('error' in parsed) return setError(parsed.error)
    setBusy(true)
    const { error } = await supabase.from('canva_links').insert({
      workspace_id: workspaceId, project_id: projectId, task_id: taskId ?? null,
      title: title.trim() || 'Design Canva', url: parsed.url, created_by: uid,
    })
    setBusy(false)
    if (error) return setError(frenchError(error.message))
    setUrl(''); setTitle('')
    await refresh()
  }

  async function setTask(id: string, task: string) {
    const { error } = await supabase.from('canva_links').update({ task_id: task || null }).eq('id', id)
    if (error) setError(frenchError(error.message))
    else await refresh()
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Retirer « ${name} » de la galerie ? Le design reste dans Canva.`)) return
    const { error } = await supabase.from('canva_links').delete().eq('id', id)
    if (error) setError(frenchError(error.message))
    else await refresh()
  }

  return (
    <div>
      <form onSubmit={add} className={'flex gap-2 ' + (compact ? 'flex-col' : 'flex-col sm:flex-row')}>
        <input className={inputCls} placeholder="Colle un lien de design Canva…" aria-label="Lien Canva" value={url} onChange={(e) => setUrl(e.target.value)} required />
        <input className={inputCls + (compact ? '' : ' sm:max-w-56')} placeholder="Nom (facultatif)" aria-label="Nom du design" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <button className={primaryBtn + ' whitespace-nowrap !px-3 !py-1.5 text-sm'} disabled={busy}>Ajouter</button>
      </form>
      <p className="mt-1 text-xs text-slate-400">Dans Canva : Partager → « Voir le lien » (accès public en lecture) → copier. L'aperçu ne s'affiche que pour un design partagé.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {isLoading && <p className="mt-3 text-sm text-slate-400">Chargement…</p>}
      {!isLoading && links.length === 0 && <p className="mt-3 text-sm text-slate-400">Aucun design pour l'instant.</p>}

      <ul className={'mt-3 grid gap-4 ' + (compact ? '' : 'sm:grid-cols-2')}>
        {links.map((l) => {
          return (
            <li key={l.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              <div className="relative aspect-video bg-slate-100 dark:bg-slate-900">
                <iframe src={canvaEmbedUrl(l.url)} title={`Aperçu : ${l.title}`} loading="lazy" allowFullScreen
                  sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full border-0" />
              </div>
              <div className="space-y-2 p-3">
                <p className="truncate font-medium" title={l.title}>🎨 {l.title}</p>
                {!compact && (
                  <label className="block text-xs text-slate-500">
                    Tâche liée
                    <select className={inputCls + ' mt-0.5 !py-1 text-sm'} value={l.task_id ?? ''} onChange={(e) => void setTask(l.id, e.target.value)}>
                      <option value="">— aucune —</option>
                      {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                  </label>
                )}
                <div className="flex items-center gap-2">
                  <a className={ghostBtn + ' !px-2 !py-1 text-xs'} href={l.url} target="_blank" rel="noopener noreferrer">Ouvrir dans Canva ↗</a>
                  {(l.created_by === uid || isAdmin) && (
                    <button type="button" className={ghostBtn + ' ml-auto !px-2 !py-1 text-xs !text-red-600'} onClick={() => void remove(l.id, l.title)}>Retirer</button>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
