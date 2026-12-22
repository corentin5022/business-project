import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Loader2, MinusCircle, AlertCircle } from 'lucide-react'
import Modal from '../../components/ui/Modal'
import { compressImage, isCompressibleImage } from '../../lib/compress'
import { fetchFileBlob, formatSize, MAX_FILE_MB, replaceFile } from '../../lib/drive'
import type { FileRow } from '../../lib/types'
import { ghostBtn, primaryBtn } from '../../lib/ui'

const MIN_BYTES = 400 * 1024
type Res = { status: 'wait' | 'work' | 'done' | 'skip' | 'error'; saved?: number; msg?: string }

// « Optimiser le stockage » : compresse les images déjà stockées (le Drive du groupe est limité à 15 Go).
export default function StorageOptimizer({ files, canEdit, onClose }: { files: FileRow[]; canEdit: (f: FileRow) => boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const cands = useMemo(
    () => files.filter((f) => isCompressibleImage(f.mime_type) && f.size_bytes >= MIN_BYTES && f.size_bytes <= MAX_FILE_MB * 1024 * 1024 && canEdit(f)).sort((a, b) => b.size_bytes - a.size_bytes),
    [files, canEdit])
  const biggest = useMemo(() => files.filter((f) => !f.url).sort((a, b) => b.size_bytes - a.size_bytes).slice(0, 5), [files])
  const [res, setRes] = useState<Record<string, Res>>({})
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const total = cands.reduce((s, f) => s + f.size_bytes, 0)
  const saved = Object.values(res).reduce((s, r) => s + (r.saved ?? 0), 0)

  async function run() {
    setRunning(true); setFinished(false)
    setRes(Object.fromEntries(cands.map((f) => [f.id, { status: 'wait' } as Res])))
    for (const f of cands) {
      setRes((r) => ({ ...r, [f.id]: { status: 'work' } }))
      try {
        const blob = await fetchFileBlob(f.id)
        const c = await compressImage(blob, f.name)
        if (!c) { setRes((r) => ({ ...r, [f.id]: { status: 'skip' } })); continue }
        await replaceFile(f.id, new File([c.blob], c.name, { type: c.type }))
        setRes((r) => ({ ...r, [f.id]: { status: 'done', saved: f.size_bytes - c.blob.size } }))
      } catch (e) {
        setRes((r) => ({ ...r, [f.id]: { status: 'error', msg: (e as Error).message } }))
      }
    }
    setRunning(false); setFinished(true)
    await qc.invalidateQueries({ queryKey: ['files'] })
    await qc.invalidateQueries({ queryKey: ['drive-quota'] })
  }

  return (
    <Modal title="Optimiser le stockage" wide onClose={() => !running && onClose()}>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Les images lourdes sont réduites (2560 px maximum) puis ré-encodées. Elles gardent leur place, leur projet et leurs liens ; seul le poids change. Le Drive du groupe ne fait que 15 Go.
      </p>

      {cands.length === 0 ? (
        <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Rien à compresser : aucune image de plus de 400 Ko que tu puisses modifier.</p>
      ) : (
        <>
          <p className="mt-3 text-sm"><strong>{cands.length} image{cands.length > 1 ? 's' : ''}</strong> ({formatSize(total)}) peuvent être compressées{finished && <> · <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatSize(saved)} libérés</span></>}.</p>
          <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-200 text-sm dark:divide-slate-700 dark:border-slate-700">
            {cands.map((f) => {
              const r = res[f.id]
              return (
                <li key={f.id} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="tnum shrink-0 text-xs text-slate-400">{formatSize(f.size_bytes)}</span>
                  <span className="w-28 shrink-0 text-right text-xs">
                    {!r && <span className="text-slate-300">—</span>}
                    {r?.status === 'wait' && <span className="text-slate-400">en attente</span>}
                    {r?.status === 'work' && <span className="inline-flex items-center gap-1 text-indigo-600"><Loader2 size={13} className="animate-spin" /> en cours</span>}
                    {r?.status === 'done' && <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 size={13} /> −{formatSize(r.saved ?? 0)}</span>}
                    {r?.status === 'skip' && <span className="inline-flex items-center gap-1 text-slate-400"><MinusCircle size={13} /> déjà optimale</span>}
                    {r?.status === 'error' && <span title={r.msg} className="inline-flex items-center gap-1 text-red-600"><AlertCircle size={13} /> échec</span>}
                  </span>
                </li>
              )
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className={primaryBtn} onClick={run} disabled={running}>{running ? 'Compression en cours…' : finished ? 'Relancer' : `Compresser ${cands.length} image${cands.length > 1 ? 's' : ''}`}</button>
            <button className={ghostBtn} onClick={onClose} disabled={running}>Fermer</button>
          </div>
        </>
      )}

      {biggest.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-700">
          <h3 className="text-sm font-medium">Les plus gros fichiers de l’espace</h3>
          <ul className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {biggest.map((f) => <li key={f.id} className="flex gap-2"><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="tnum shrink-0">{formatSize(f.size_bytes)}</span></li>)}
          </ul>
          <p className="mt-2 text-xs text-slate-400">Les PDF, Word, Excel et vidéos sont déjà compressés : le seul vrai gain est de supprimer ce qui ne sert plus.</p>
        </div>
      )}
    </Modal>
  )
}
