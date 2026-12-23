import { FreshPanel, useIsNew } from '../../components/Fresh'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { backupIsStale, backupNow, backupSummary, downloadBackup, listBackups, restoreBackup, restoreIsEmpty, restoreSummary, type RestoreResult } from '../../lib/backups'
import { timeAgo } from '../../lib/dates'
import { exportWorkspace, formatSize, getDriveQuota, type ExportResult } from '../../lib/drive'
import { inviteMessage } from '../../lib/invite'
import { ghostBtn, primaryBtn } from '../../lib/ui'
import { useMembers, type WorkspaceInfo } from '../../hooks/useData'
import Avatar from '../../components/layout/Avatar'
import { useTasks } from '../../hooks/useProjects'
import { teamWorkload } from '../../lib/workload'
import { useAbsences } from '../../hooks/useExtras'
import { REASON_LABELS, dayKey, rangeLabel, upcomingAbsences } from '../../lib/absences'

export default function TeamPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  const isFresh = useIsNew('equipe')
  const { data: members } = useMembers(info.workspace.id)
  const { session } = useAuth()
  const { data: allTasks = [] } = useTasks()
  const { data: absences = [] } = useAbsences(info.workspace.id)
  const qc = useQueryClient()
  const isAdmin = info.role === 'admin'
  const [roleError, setRoleError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const backups = useQuery({ queryKey: ['backups', info.workspace.id], queryFn: () => listBackups(info.workspace.id), enabled: isAdmin, retry: false })
  const [saving, setSaving] = useState(false)
  const push = useQuery({
    queryKey: ['push-members', info.workspace.id],
    staleTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('push_members', { ws: info.workspace.id })
      if (error) throw error
      return new Set(data as string[])
    },
  })
  const [backupError, setBackupError] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [resto, setResto] = useState<{ id: string; preview: RestoreResult | null; busy: boolean; done: RestoreResult | null } | null>(null)

  async function openRestore(id: string) {
    setBackupError(null); setResto({ id, preview: null, busy: true, done: null })
    try { setResto({ id, preview: await restoreBackup(id, true), busy: false, done: null }) }
    catch (e) { setResto(null); setBackupError((e as Error).message) }
  }
  async function confirmRestore() {
    if (!resto) return
    setResto({ ...resto, busy: true }); setBackupError(null)
    try {
      const done = await restoreBackup(resto.id, false)
      setResto({ ...resto, busy: false, done })
      await qc.invalidateQueries()
    } catch (e) { setResto(null); setBackupError((e as Error).message) }
  }
  const [codeError, setCodeError] = useState<string | null>(null)

  async function newCode() {
    if (!window.confirm('Changer le code d’invitation ? L’ancien code ne fonctionnera plus. Les personnes déjà dans l’équipe ne sont pas touchées.')) return
    setCodeError(null)
    const { data, error } = await supabase.rpc('regenerate_invite_code', { ws: info.workspace.id })
    if (error) return setCodeError(error.message)
    setCode(data as string)
    await qc.invalidateQueries({ queryKey: ['workspace'] })
  }

  async function setRole(userId: string, role: 'admin' | 'member') {
    setRoleError(null); setBusyId(userId)
    const { error } = await supabase.from('workspace_members').update({ role }).eq('workspace_id', info.workspace.id).eq('user_id', userId)
    if (error) setRoleError(error.message)
    await qc.invalidateQueries({ queryKey: ['members', info.workspace.id] })
    setBusyId(null)
  }
  async function saveNow() {
    setSaving(true); setBackupError(null)
    try { await backupNow(info.workspace.id); await backups.refetch() } catch (e) { setBackupError((e as Error).message) }
    setSaving(false)
  }
  async function download(b: Parameters<typeof downloadBackup>[0]) {
    setBackupError(null)
    try { await downloadBackup(b, info.workspace.name) } catch (e) { setBackupError((e as Error).message) }
  }
  const [copied, setCopied] = useState<'code' | 'message' | null>(null)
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

  const invite = code ?? info.workspace.invite_code
  const message = inviteMessage(info.workspace.name, invite)
  async function copy(what: 'code' | 'message') {
    setCodeError(null)
    try {
      await navigator.clipboard.writeText(what === 'code' ? invite : message)
      setCopied(what)
      setTimeout(() => setCopied(null), 1500)
    } catch { setCodeError('La copie a été refusée par le navigateur : sélectionne le code et copie-le à la main.') }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Équipe</h1>
      <div className="mt-4">
        <FreshPanel title="Nouveaux dans l'équipe" items={(members ?? []).filter((m) => isFresh(m.created_at, m.user_id)).map((m) => ({ id: m.user_id, content: <b>{m.profiles?.first_name} {m.profiles?.last_name}</b> }))} />
      </div>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
        <h2 className="font-medium">Inviter un membre</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Envoie le message d’invitation : la personne ouvre le lien, crée son compte, et le code est déjà rempli.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={() => copy('message')} className={primaryBtn}>{copied === 'message' ? 'Message copié ✓' : 'Copier le message d’invitation'}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={ghostBtn}>Envoyer sur WhatsApp</a>
        </div>
        <p className="mt-4 text-xs text-slate-400">Ou seulement le code :</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <code data-testid="invite-code" className="rounded-lg bg-slate-100 px-4 py-2 text-lg tracking-widest dark:bg-slate-900">
            {invite}
          </code>
          <button onClick={() => copy('code')} className={ghostBtn}>
            {copied === 'code' ? 'Copié ✓' : 'Copier'}
          </button>
          {isAdmin && <button onClick={newCode} className={ghostBtn}>Changer le code</button>}
        </div>
        {codeError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{codeError}</p>}
        {isAdmin && <p className="mt-3 text-xs text-slate-400">Quand toute l’équipe est entrée, change le code : plus personne ne pourra rejoindre avec l’ancien.</p>}
      </section>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800" aria-labelledby="charge-titre">
        <h2 id="charge-titre" className="font-medium">Charge de l’équipe</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Tâches ouvertes par personne, tous projets confondus : pour répartir équitablement.</p>
        {(() => {
          const ids = (members ?? []).map((m) => m.user_id)
          const { rows, unassigned } = teamWorkload(allTasks, ids)
          const max = Math.max(1, ...rows.map((r) => r.open))
          const byId = new Map((members ?? []).map((m) => [m.user_id, m.profiles]))
          const todayKey = dayKey(Date.now()), weekEnd = dayKey(Date.now() + 7 * 864e5)
          const soon = upcomingAbsences(absences, todayKey).filter((a) => a.starts_on <= weekEnd)
          return (
            <>
              <ul className="mt-4 flex flex-col gap-3">
                {rows.map((r) => {
                  const p = byId.get(r.userId)
                  return (
                    <li key={r.userId} className="flex items-center gap-3 text-sm">
                      <Avatar profile={p ?? undefined} size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-3">
                          <span className="truncate font-medium">{p ? p.first_name : 'Ancien membre'}</span>
                          <span className="tnum text-xs text-slate-500">
                            {r.open} ouverte{r.open > 1 ? 's' : ''}
                            {r.week > 0 && <span className="ml-1.5 text-amber-600 dark:text-amber-400">· {r.week} cette semaine</span>}
                            {r.late > 0 && <b className="ml-1.5 text-red-600 dark:text-red-400">· {r.late} en retard</b>}
                            {(() => { const a = soon.find((x) => x.user_id === r.userId); return a ? <span className="ml-1.5 text-slate-500" title={rangeLabel(a)}>· 🌴 {REASON_LABELS[a.reason].toLowerCase()} {rangeLabel(a)}</span> : null })()}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700" role="img" aria-label={`${r.open} tâches ouvertes`}>
                          <div className={'h-full rounded-full ' + (r.late ? 'bg-red-500' : 'bg-indigo-500')} style={{ width: Math.round((r.open / max) * 100) + '%' }} />
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
              {unassigned > 0 && <p className="mt-3 text-xs text-slate-400">{unassigned} tâche{unassigned > 1 ? 's' : ''} sans responsable pour l’instant.</p>}
            </>
          )
        })()}
      </section>

      {push.data && (
        <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800" aria-labelledby="notif-titre">
          <h2 id="notif-titre" className="font-medium">Notifications sur téléphone</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Qui sera prévenu même quand l’appli est fermée. <Link className="text-indigo-600 underline dark:text-indigo-300" to="/notifications/preferences">Activer les miennes et faire un test</Link></p>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">
            {members?.map((m) => (
              <li key={m.user_id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{m.profiles?.first_name} {m.profiles?.last_name}</span>
                {push.data.has(m.user_id)
                  ? <span className="shrink-0 text-emerald-600 dark:text-emerald-400">✓ activées</span>
                  : <span className="shrink-0 text-amber-600 dark:text-amber-400">pas encore</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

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

      {isAdmin && (
        <section className="mt-6 rounded-2xl bg-white p-5 shadow dark:bg-slate-800">
          <h2 className="font-medium">Sauvegardes</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            L'appli sauvegarde tout l'espace <strong>chaque dimanche</strong> et garde les 8 dernières. Tu peux en faire une tout de suite et la télécharger sur ton ordinateur.
          </p>
          {backups.data && backupIsStale(backups.data) && (
            <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              Aucune sauvegarde récente. Clique sur « Sauvegarder maintenant ».
            </p>
          )}
          <button className={primaryBtn + ' mt-3'} onClick={saveNow} disabled={saving}>{saving ? 'Sauvegarde…' : 'Sauvegarder maintenant'}</button>
          {backupError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{backupError}</p>}
          {backups.isError && <p className="mt-2 text-sm text-slate-400">Liste indisponible pour l'instant.</p>}
          <ul className="mt-3 flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-700">
            {backups.data?.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{new Date(b.created_at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</span>{' '}
                  <span className="text-slate-400">({b.kind === 'auto' ? 'automatique' : b.kind === 'manuel' ? 'manuelle' : 'avant une restauration'}, {timeAgo(b.created_at)})</span>
                  <span className="block text-slate-500 dark:text-slate-400">{backupSummary(b.counts)}</span>
                </span>
                <button className={ghostBtn} onClick={() => download(b)}>Télécharger</button>
                <button className={ghostBtn} onClick={() => openRestore(b.id)} disabled={resto?.busy}>Restaurer…</button>
                {resto?.id === b.id && (
                  <div className="basis-full rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900" role="region" aria-label="Restauration">
                    {resto.busy && !resto.done && <p>{resto.preview ? 'Restauration en cours…' : 'Analyse de la sauvegarde…'}</p>}
                    {resto.done ? (
                      <>
                        <p role="status" className="text-emerald-700 dark:text-emerald-400">
                          ✓ {restoreIsEmpty(resto.done) ? 'Rien à restaurer : tout était déjà là.' : `Récupéré : ${restoreSummary(resto.done) ?? 'quelques liens entre éléments'}.`}
                        </p>
                        <button className={ghostBtn + ' mt-2'} onClick={() => setResto(null)}>Fermer</button>
                      </>
                    ) : resto.preview && (
                      <>
                        {restoreIsEmpty(resto.preview)
                          ? <p>Rien à récupérer : tout ce que contient cette sauvegarde est déjà présent.</p>
                          : <p>Cette sauvegarde permet de <strong>récupérer</strong> : {restoreSummary(resto.preview) ?? 'quelques liens entre éléments'}.</p>}
                        <p className="mt-1 text-slate-500 dark:text-slate-400">
                          Rien de ce qui existe aujourd’hui n’est supprimé ni modifié : seul ce qui a disparu revient. Une sauvegarde de sécurité est faite juste avant. Les fichiers déposés ne sont pas concernés (ceux d’une tâche supprimée restent 30 jours dans la corbeille de Google Drive).
                        </p>
                        <div className="mt-2 flex gap-2">
                          {!restoreIsEmpty(resto.preview) && <button className={primaryBtn} onClick={confirmRestore} disabled={resto.busy}>Restaurer</button>}
                          <button className={ghostBtn} onClick={() => setResto(null)}>Annuler</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
            {backups.data?.length === 0 && <li className="py-2 text-slate-400">Aucune sauvegarde pour l'instant.</li>}
          </ul>
        </section>
      )}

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
              {isAdmin && m.user_id !== session?.user.id && (
                <button className={ghostBtn + ' !px-2.5 !py-1 text-xs'} disabled={busyId === m.user_id}
                  onClick={() => setRole(m.user_id, m.role === 'admin' ? 'member' : 'admin')}>
                  {m.role === 'admin' ? 'Retirer admin' : 'Nommer admin'}
                </button>
              )}
            </li>
          ))}
        </ul>
        {roleError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{roleError}</p>}
        {isAdmin && (members?.filter((m) => m.role === 'admin').length ?? 0) < 2 && (members?.length ?? 0) > 1 && (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Conseil : nomme un deuxième administrateur, au cas où ton compte poserait problème.</p>
        )}
      </section>
    </div>
  )
}
