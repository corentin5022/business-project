import { useEffect, useState } from 'react'
import { WRITE_ERROR } from '../lib/write'

// Petit message rouge quand une action n'a pas pu être enregistrée (réseau coupé, droits…).
export default function WriteErrorToast() {
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onError = (e: Event) => {
      setMessage((e as CustomEvent<string>).detail)
      clearTimeout(timer)
      timer = setTimeout(() => setMessage(null), 8000)
    }
    window.addEventListener(WRITE_ERROR, onError)
    return () => { window.removeEventListener(WRITE_ERROR, onError); clearTimeout(timer) }
  }, [])
  if (!message) return null
  return (
    <div role="alert" className="fixed inset-x-3 z-[60] mx-auto flex max-w-md items-start gap-3 rounded-xl bg-red-600 px-4 py-3 text-sm text-white shadow-xl" style={{ bottom: 'calc(var(--bottom-bar) + 0.75rem)' }}>
      <span className="min-w-0 flex-1"><b>Action non enregistrée.</b> {message}</span>
      <button onClick={() => setMessage(null)} aria-label="Fermer" className="rounded px-1 hover:bg-white/20">✕</button>
    </div>
  )
}
