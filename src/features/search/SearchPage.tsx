import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { WorkspaceInfo } from '../../hooks/useData'
import { useProjects } from '../../hooks/useProjects'
import { useChannels } from '../../hooks/useChat'
import { useSearch, type SearchHit, type SearchKind } from '../../hooks/useSearch'
import { timeAgo } from '../../lib/dates'
import { inputCls } from '../../lib/ui'

const KINDS: { kind: SearchKind; label: string; icon: string }[] = [
  { kind: 'task', label: 'Tâches', icon: '✅' },
  { kind: 'message', label: 'Messages', icon: '💬' },
  { kind: 'file', label: 'Fichiers', icon: '📎' },
  { kind: 'note', label: 'Notes', icon: '📝' },
  { kind: 'canva', label: 'Designs Canva', icon: '🎨' },
]

// Le serveur entoure les mots trouvés de << >> : on les met en surbrillance sans injecter de HTML.
function Highlight({ text }: { text: string }): ReactNode {
  return text.split(/(<<.*?>>)/g).map((part, i) =>
    part.startsWith('<<') && part.endsWith('>>')
      ? <mark key={i} className="rounded bg-yellow-200 px-0.5 text-inherit dark:bg-yellow-700/60">{part.slice(2, -2)}</mark>
      : part)
}

function hitLink(h: SearchHit): string {
  switch (h.kind) {
    case 'task': return `/projets/${h.project_id}?tache=${h.id}`
    case 'message': return `/chat/${h.channel_id}`
    case 'note': return `/notes/${h.id}`
    case 'canva': return `/projets/${h.project_id}?onglet=canva`
    case 'file':
      if (h.task_id) return `/projets/${h.project_id}?tache=${h.task_id}`
      return h.project_id ? `/projets/${h.project_id}?onglet=fichiers` : '/fichiers'
  }
}

export default function SearchPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  const [text, setText] = useState(urlQuery)
  const { data: projects = [] } = useProjects(info.workspace.id, { all: true })
  const { data: channels = [] } = useChannels(info.workspace.id)
  const { data: hits = [], isFetching, error } = useSearch(urlQuery)

  // Le champ de la barre latérale change l'adresse : on suit.
  useEffect(() => { setText(urlQuery) }, [urlQuery])
  // Frappe dans la page : on attend une courte pause avant de chercher.
  useEffect(() => {
    if (text === urlQuery) return
    const t = setTimeout(() => setParams(text ? { q: text } : {}, { replace: true }), 300)
    return () => clearTimeout(t)
  }, [text, urlQuery, setParams])

  const where = (h: SearchHit) =>
    h.kind === 'message' ? '#' + (channels.find((c) => c.id === h.channel_id)?.name ?? 'canal')
      : h.project_id ? (projects.find((p) => p.id === h.project_id)?.name ?? '') : 'Général'
  const groups = useMemo(() => KINDS.map((k) => ({ ...k, items: hits.filter((h) => h.kind === k.kind) })).filter((g) => g.items.length), [hits])
  const short = urlQuery.trim().length < 2

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold">Recherche</h1>
      <input autoFocus type="search" className={inputCls + ' mt-3'} placeholder="Chercher dans les tâches, messages, fichiers, notes et designs Canva…"
        aria-label="Recherche" value={text} onChange={(e) => setText(e.target.value)} />
      <p className="mt-1 text-xs text-slate-400">Astuce : Ctrl+K (ou ⌘K sur Mac) ouvre la recherche depuis n'importe où. Les débuts de mots suffisent.</p>

      {short && <p className="mt-6 text-slate-500">Tape au moins 2 lettres.</p>}
      {error && <p role="alert" className="mt-4 text-red-600 dark:text-red-400">La recherche a échoué. Réessaie dans un instant.</p>}
      {!short && !isFetching && !error && groups.length === 0 && <p className="mt-6 text-slate-500">Aucun résultat pour « {urlQuery} ».</p>}
      {!short && isFetching && <p className="mt-4 text-sm text-slate-400" role="status">Recherche…</p>}

      {groups.map((g) => (
        <section key={g.kind} className="mt-6">
          <h2 className="mb-2 font-medium">{g.icon} {g.label} <span className="text-sm font-normal text-slate-400">({g.items.length})</span></h2>
          <ul className="space-y-2">
            {g.items.map((h) => (
              <li key={h.kind + h.id}>
                <Link to={hitLink(h)} className="block rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800">
                  <p className="font-medium"><Highlight text={h.kind === 'message' ? '' : h.title} />{h.kind === 'message' && <span className="text-sm font-normal"><Highlight text={h.snippet} /></span>}</p>
                  {h.kind !== 'message' && h.snippet && h.snippet !== h.title && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500"><Highlight text={h.snippet} /></p>}
                  <p className="mt-1 text-xs text-slate-400">{where(h)} · {timeAgo(h.created_at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
