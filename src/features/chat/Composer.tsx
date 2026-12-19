import { useMemo, useRef, useState } from 'react'
import type { Profile } from '../../lib/types'
import { inputCls, ghostBtn, primaryBtn } from '../../lib/ui'

// Zone de saisie : Entrée envoie, Maj+Entrée = retour à la ligne, @ ouvre la liste des membres.
export default function Composer({ people, placeholder, onSend, initial = '', submitLabel = 'Envoyer', onCancel }: {
  people: Map<string, Profile>
  placeholder: string
  onSend: (body: string) => Promise<void>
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

  const query = useMemo(() => {
    const m = /(?:^|\s)@([\p{L}-]*)$/u.exec(text.slice(0, pos))
    return m ? m[1].toLowerCase() : null
  }, [text, pos])
  const suggestions = useMemo(
    () => query === null ? [] : [...people.values()].filter((p) => p.first_name && p.first_name.toLowerCase().startsWith(query)).slice(0, 5),
    [query, people],
  )

  function insert(p: Profile) {
    const before = text.slice(0, pos).replace(/@[\p{L}-]*$/u, `@${p.first_name} `)
    const next = before + text.slice(pos)
    setText(next)
    setPick(0)
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(before.length, before.length); setPos(before.length) })
  }

  async function submit() {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true); setError(null)
    try { await onSend(body); setText('') } catch (e) { setError((e as Error).message) }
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
      <div className="mt-1 flex items-center justify-between">
        <p className="text-xs text-slate-400">Entrée pour envoyer · Maj+Entrée pour aller à la ligne · @ pour mentionner</p>
        <div className="flex gap-2">
          {onCancel && <button type="button" className={ghostBtn} onClick={onCancel}>Annuler</button>}
          <button type="button" className={primaryBtn + ' !px-3 !py-1.5 text-sm'} disabled={busy || !text.trim()} onClick={submit}>{submitLabel}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}
