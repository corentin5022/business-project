// Quelles notifications sont « consultées » quand on est sur une page, et lesquelles retirer du téléphone.

/** Vrai si la page affichée est celle vers laquelle pointe la notification. */
export function isSeenOn(link: string | null, pathname: string, search: string): boolean {
  if (!link) return false
  const [path, query = ''] = link.split('?')
  if (path !== pathname) return false
  const here = new URLSearchParams(search)
  // « msg » désigne un message précis : avoir la discussion sous les yeux suffit.
  return [...new URLSearchParams(query)].every(([k, v]) => k === 'msg' || here.get(k) === v)
}

type Shown = { tag: string; close: () => void }

/** Retire du téléphone les notifications déjà lues (l'étiquette d'une notification est son identifiant). */
export function closeRead(shown: readonly Shown[], items: readonly { id: string; read_at: string | null }[]) {
  const read = new Set(items.filter((n) => n.read_at).map((n) => n.id))
  for (const n of shown) if (read.has(n.tag)) n.close()
}
