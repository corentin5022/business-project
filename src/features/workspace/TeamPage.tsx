import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { exportWorkspace, formatSize, getDriveQuota, type ExportResult } from '../../lib/drive'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import Avatar from '../../components/layout/Avatar'

export default function TeamPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const { data: members } = useMembers(info.workspace.id)
  const [copied, setCopied] = useState(false)
  const quota = useQuery({ queryKey: ['drive-quota'], queryFn: getDriveQuota, staleTime: 60_000, retry: false })
  const [exporting, setExporting] = useState(false)
  const [exported, setExported] = useState<ExportResult | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  async function runExport() {
    setExporting(true); setExportError(null); setExported(null)
    try { setExported(await exportWorkspace(info.workspace.id)); void quota.refetch() }
    catch (e) { setExportError((e as Error).message) }
    setExporting(false)
  }
  const q = quota.data
  const pct = q?.limit ? Math.min(100, Math.round((q.used / q.limit) * 100)) : null

  async function copy() {
    await navigator.clipboard.writeText(info.workspace.invite_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Équipe</h1>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
        <h2 className="font-medium">Inviter un membre</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Donne ce code : la personne crée son compte, puis le saisit pour rejoindre l'espace.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <code data-testid="invite-code" className="rounded-lg bg-slate-100 px-4 py-2 text-lg tracking-widest dark:bg-slate-900">
            {info.workspace.invite_code}
          </code>
          <button onClick={copy} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-500">
            {copied ? 'Copié ✓' : 'Copier'}
          </button>
        </div>
      </section>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
        <h2 className="font-medium">Stockage et archive</h2>
        <div className="mt-2 text-sm">
          {quota.isLoading && <p className="text-slate-400">Lecture de l'espace Drive…</p>}
          {quota.isError && <p className="text-slate-400">Espace Drive indisponible pour l'instant.</p>}
          {q && (
            <div>
              <p>Drive du groupe : <strong>{formatSize(q.used)}</strong> utilisés{q.limit ? <> sur {formatSize(q.limit)} ({formatSize(q.limit - q.used)} disponibles)</> : ''}</p>
              {pct !== null && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="progressbar" aria-label="Espace Drive utilisé" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className={'h-full ' + (pct > 85 ? 'bg-red-500' : 'bg-indigo-600')} style={{ width: Math.max(pct, 1) + '%' }} />
                </div>
              )}
            </div>
          )}
        </div>
        {info.role === 'admin' && (
          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Enregistre une archive de toutes les tâches, messages et notes (JSON + CSV pour Excel) dans le Drive du groupe, dossier « Business Project / Exports ».
            </p>
            <button className={(exported ? ghostBtn : primaryBtn) + ' mt-2'} onClick={runExport} disabled={exporting}>
              {exporting ? 'Export en cours…' : 'Exporter les données'}
            </button>
            {exportError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{exportError}</p>}
            {exported && (
              <p role="status" className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
                ✓ « {exported.folder_name} » créé dans le Drive : {exported.counts.projets} projet(s), {exported.counts.taches} tâche(s), {exported.counts.messages} message(s), {exported.counts.notes} note(s).{' '}
                <a className="underline" href={exported.folder_url} target="_blank" rel="noopener noreferrer">Ouvrir dans Google Drive ↗</a>
              </p>
            )}
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-medium">Membres ({members?.length ?? 0})</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {members?.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm dark:bg-slate-800">
              <Avatar profile={m.profiles} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.profiles?.first_name} {m.profiles?.last_name}</p>
                <p className="truncate text-sm text-slate-500 dark:text-slate-400">{m.profiles?.email}</p>
              </div>
              {m.role === 'admin' && (
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">admin</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
