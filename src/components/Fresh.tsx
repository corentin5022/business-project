import { createContext, useContext, type ReactNode } from 'react'
import { useAuth } from '../features/auth/AuthProvider'
import { isNew, type Fresh } from '../lib/fresh'
import type { SeenSection } from '../lib/badges'

export const FreshContext = createContext<Fresh>(null)

export function useIsNew(section: SeenSection) {
  const fresh = useContext(FreshContext)
  const { session } = useAuth()
  return (at: string | null | undefined, by: string | null | undefined) => isNew(fresh, section, at, by, session?.user.id)
}

export const Tag = () => <span className="ml-1.5 inline-block shrink-0 rounded-md bg-red-600 px-1.5 align-middle text-[10px] font-bold uppercase leading-4 text-white">Nouveau</span>

export function NewTag({ section, at, by }: { section: SeenSection; at: string | null | undefined; by: string | null | undefined }) {
  return useIsNew(section)(at, by) ? <Tag /> : null
}

// Pour les pages où les nouveautés seraient noyées (calendrier, dossiers) : la liste en haut de page.
export function FreshPanel({ title, items }: { title: string; items: { id: string; content: ReactNode }[] }) {
  if (items.length === 0) return null
  return (
    <section aria-label={title} className="mb-4 rounded-xl border border-red-200 bg-red-50/60 p-3 dark:border-red-500/30 dark:bg-red-500/10">
      <p className="text-sm font-semibold">{title}<Tag /></p>
      <ul className="mt-2 flex flex-col gap-1 text-sm">{items.map((i) => <li key={i.id}>{i.content}</li>)}</ul>
    </section>
  )
}
