import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import Modal from '../../components/ui/Modal'
import { inputCls, primaryBtn } from '../../lib/ui'
import type { Project } from '../../lib/types'

/** Copie la structure d'un projet (tâches, sous-tâches, dépendances) vers un nouveau projet : sans dates, sans responsables. */
export default function DuplicateModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const [name, setName] = useState(`${project.name} (copie)`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const qc = useQueryClient()
  return (
    <Modal title="Dupliquer le projet" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null)
        const { data, error } = await supabase.rpc('duplicate_project', { p_project: project.id, p_name: name.trim() })
        setBusy(false)
        if (error) return setError(frenchError(error.message))
        await qc.invalidateQueries()
        onClose(); navigate(`/projets/${data as string}`)
      }}>
        <label className="text-sm">Nom du nouveau projet
          <input autoFocus required maxLength={120} className={inputCls + ' mt-1'} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
          Sont copiés : les tâches (titre, description, priorité), les sous-tâches (décochées) et les dépendances.
          Ne sont pas copiés : les dates, les responsables, les fichiers, les notes, les messages.
        </p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className={primaryBtn} disabled={busy || !name.trim()}>{busy ? 'Copie…' : 'Dupliquer'}</button>
      </form>
    </Modal>
  )
}
