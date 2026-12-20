import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import Modal from '../../components/ui/Modal'
import { ghostBtn, inputCls, primaryBtn } from '../../lib/ui'

export default function PollModal({ channelId, onClose, onCreated }: { channelId: string; onClose: () => void; onCreated: () => void }) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [multiple, setMultiple] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const filled = options.map((o) => o.trim()).filter(Boolean)
  const ok = question.trim() !== '' && new Set(filled).size >= 2

  return (
    <Modal title="Nouveau sondage" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null)
        const { error } = await supabase.rpc('create_poll', { p_channel: channelId, p_question: question.trim(), p_options: filled, p_multiple: multiple })
        setBusy(false)
        if (error) return setError(frenchError(error.message))
        onCreated(); onClose()
      }}>
        <label className="text-sm">Question
          <input autoFocus required maxLength={200} className={inputCls + ' mt-1'} placeholder="Quelle date pour la réunion ?" value={question} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm">Choix (2 minimum)</legend>
          {options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input className={inputCls} maxLength={100} aria-label={`Choix ${i + 1}`} placeholder={`Choix ${i + 1}`} value={o}
                onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
              {options.length > 2 && <button type="button" className={ghostBtn} aria-label={`Retirer le choix ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))}>✕</button>}
            </div>
          ))}
          {options.length < 10 && <button type="button" className={ghostBtn + ' w-fit'} onClick={() => setOptions([...options, ''])}>+ Ajouter un choix</button>}
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} />Autoriser plusieurs choix</label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className={primaryBtn} disabled={busy || !ok}>Publier le sondage</button>
      </form>
    </Modal>
  )
}
