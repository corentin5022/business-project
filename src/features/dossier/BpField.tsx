import { useEffect, useRef, useState } from 'react'
import { frenchError } from '../../lib/errors'
import { inputCls } from '../../lib/ui'

/** Champ qui s'enregistre tout seul quand on quitte la case. */
export default function BpField({ label, value, onSave, multiline, placeholder, type = 'text', hint, suffix }: {
  label: string; value: string; onSave: (v: string) => Promise<void>; multiline?: boolean; placeholder?: string
  type?: 'text' | 'number'; hint?: string; suffix?: string
}) {
  const [v, setV] = useState(value)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [err, setErr] = useState('')
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setV(value) }, [value])
  async function commit() {
    focused.current = false
    if (v === value) return
    setState('saving')
    try { await onSave(v); setState('saved'); setTimeout(() => setState('idle'), 1500) }
    catch (e) { setErr(frenchError((e as Error).message)); setState('error') }
  }
  const common = {
    className: inputCls, value: v, placeholder, 'aria-label': label,
    onFocus: () => { focused.current = true },
    onBlur: commit,
    onChange: (e: { target: { value: string } }) => setV(e.target.value),
  }
  return (
    <label className="block text-sm">
      <span className="flex items-center gap-2 font-medium">{label}
        <span className="text-xs font-normal text-slate-400" aria-live="polite">
          {state === 'saving' ? 'Enregistrement…' : state === 'saved' ? '✓ Enregistré' : state === 'error' ? <span className="text-red-600">{err}</span> : ''}
        </span>
      </span>
      {hint && <span className="block text-xs text-slate-400">{hint}</span>}
      <span className="mt-1 flex items-center gap-2">
        {multiline ? <textarea rows={3} maxLength={4000} {...common} /> : <input type={type} inputMode={type === 'number' ? 'decimal' : undefined} maxLength={500} {...common} />}
        {suffix && <span className="shrink-0 text-slate-500">{suffix}</span>}
      </span>
    </label>
  )
}
