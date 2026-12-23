// « Partager → Business Project » depuis le téléphone (Android) : l'appli s'ouvre avec ?lien_partage=…
// On met le contenu de côté, et la zone de publication de l'Actualité le reprend.
const KEY = 'bp-share'
const HOUR = 3_600_000

/** Le texte à proposer en publication, ou null si l'adresse ne contient aucun partage. */
export function readShare(search: string): string | null {
  const q = new URLSearchParams(search)
  const [title, text, url] = ['titre_partage', 'texte_partage', 'lien_partage'].map((k) => q.get(k)?.trim() ?? '')
  if (!title && !text && !url) return null
  // Android met souvent le lien dans le texte : ne pas le répéter.
  const parts = [title && !text.includes(title) ? title : '', text, url && !text.includes(url) ? url : '']
  return parts.filter(Boolean).join('\n').slice(0, 4000)
}

export function pendingShare(now = Date.now()): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { body: string; at: number } | null
    return saved && now - saved.at < HOUR ? saved.body : null
  } catch { return null }
}

export const forgetShare = () => localStorage.removeItem(KEY)

/** Au démarrage : range le partage et nettoie la barre d'adresse. */
export function captureShare() {
  const body = readShare(window.location.search)
  if (!body) return
  localStorage.setItem(KEY, JSON.stringify({ body, at: Date.now() }))
  window.history.replaceState(null, '', window.location.pathname + '#/actualite')
}
