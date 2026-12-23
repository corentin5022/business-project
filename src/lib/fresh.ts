// Étiquettes « Nouveau » : ce que les autres ont ajouté depuis ma dernière visite de la page.
import type { SeenSection } from './badges'

export type Fresh = { section: SeenSection; since: string } | null

export function isNew(fresh: Fresh, section: SeenSection, at: string | null | undefined, by: string | null | undefined, me: string | undefined): boolean {
  if (!fresh || fresh.section !== section || !at) return false
  return by !== me && Date.parse(at) > Date.parse(fresh.since)
}

/** Qui a lu jusqu'à ce message, auteur non compris. */
export function readersOf(createdAt: string, authorId: string, reads: ReadonlyMap<string, string>, memberIds: readonly string[]) {
  const others = memberIds.filter((id) => id !== authorId)
  const seen = others.filter((id) => { const r = reads.get(id); return !!r && Date.parse(r) >= Date.parse(createdAt) })
  return { seen, all: others.length > 0 && seen.length === others.length }
}
