import { useMemo, useRef, useState } from 'react'
import type { Profile } from '../../lib/types'
import { inputCls, ghostBtn, primaryBtn } from '../../lib/ui'

// Zone de saisie : Entrée envoie, Maj+Entrée = retour à la ligne, @ ouvre la liste des membres.
export default function Composer({ people, placeholder, onSend, initial = '', submitLabel = 'Envoyer', onCancel, attachments, onPoll }: {
  people: Map<string, Profile>
  placeholder: string
  onSend: (body: string, files: File[]) => Promise<void>
  attachments?: boolean
  onPoll?: () => void
  initial?: string
  submitLabel?: string
  onCancel?: () => void
}) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pos, setPos] = useState(0)
  const [pick, setPick] = useState(0)
  const ref = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])

  const query = useMemo(() => {
    const m = /(?:^|\s)@([\p{L}-]*)$/u.exec(text.slice(0, pos))
    return m ? m[1].toLowerCase() : null
  }, [text, pos])
  const suggestions = useMemo(() => {
    if (query === null) return []
    const list = [...people.values()].filter((p) => p.first_name && p.first_name.toLowerCase().startsWith(query)).slice(0, 5)
    // @tous prévient toute l'équipe
    if ('tous'.startsWith(query)) list.unshift({ id: '__tous', email: null, first_name: 'tous', last_name: '(toute l’équipe)', avatar_url: null })
    return list.slice(0, 6)
  }, [query, people])

  function insert(p: Profile) {
    const before = text.slice(0, pos).replace(/@[\p{L}-]*$/u, `@${p.first_name} `)
    const next = before + text.slice(pos)
    setText(next)
    setPick(0)
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(before.length, before.length); setPos(before.length) })
  }

  async function submit() {
    const body = text.trim()
    if ((!body && files.length === 0) || busy) return
    setBusy(true); setError(null)
    try { await onSend(body, files); setText(''); setFiles([]) } catch (e) { setError((e as Error).message); setFiles([]) }
    setBusy(false)
    ref.current?.focus()
  }

  return (
    <div className="relative">
      {suggestions.length > 0 && (
        <ul role="listbox" className="absolute bottom-full z-10 mb-1 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-600 dark:bg-slate-800">
          {suggestions.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === pick}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); insert(p) }}
                className={'block w-full px-3 py-1.5 text-left text-sm ' + (i === pick ? 'bg-indigo-50 dark:bg-indigo-950' : '')}>
                @{p.first_name} <span className="text-slate-400">{p.last_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <textarea ref={ref} rows={initial ? 3 : 2} className={inputCls + ' resize-none'} placeholder={placeholder} value={text} aria-label={placeholder}
        onChange={(e) => { setText(e.target.value); setPos(e.target.selectionStart) }}
        onSelect={(e) => setPos((e.target as HTMLTextAreaElement).selectionStart)}
        onKeyDown={(e) => {
          if (suggestions.length > 0) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setPick((pick + 1) % suggestions.length); return }
            if (e.key === 'ArrowUp') { e.preventDefault(); setPick((pick + suggestions.length - 1) % suggestions.length); return }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insert(suggestions[pick]); return }
            if (e.key === 'Escape') { e.preventDefault(); setPos(0); return }
          }
          if (e.key === 'Escape' && onCancel) onCancel()
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit() }
        }} />
      {files.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-1">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-700">
              📎 {f.name}
              <button type="button" aria-label={`Retirer ${f.name}`} className="text-slate-400 hover:text-red-600" onClick={() => setFiles(files.filter((_, j) => j !== i))}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1 flex items-center justify-between">
        <p className="text-xs text-slate-400">Entrée pour envoyer · Maj+Entrée pour aller à la ligne · @ pour mentionner</p>
        <div className="flex gap-2">
          {attachments && (
            <>
              <input ref={picker} type="file" multiple hidden onChange={(e) => { if (e.target.files) setFiles((cur) => [...cur, ...Array.from(e.target.files!)]); e.target.value = '' }} />
              <button type="button" className={ghostBtn + ' !px-3 !py-1.5'} onClick={() => picker.current?.click()} aria-label="Joindre un fichier" title="Joindre un fichier">📎</button>
            </>
          )}
          {onPoll && <button type="button" className={ghostBtn + ' !px-3 !py-1.5'} onClick={onPoll} aria-label="Créer un sondage" title="Créer un sondage">📊</button>}
          {onCancel && <button type="button" className={ghostBtn} onClick={onCancel}>Annuler</button>}
          <button type="button" className={primaryBtn + ' !px-3 !py-1.5 text-sm'} disabled={busy || (!text.trim() && files.length === 0)} onClick={submit}>{busy && files.length > 0 ? 'Envoi…' : submitLabel}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}
