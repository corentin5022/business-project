// Analyse d'un lien de design Canva et fabrication du lien d'intégration (aperçu).
export type CanvaInfo = { url: string; embedUrl: string }

export function parseCanvaLink(raw: string): CanvaInfo | { error: string } {
  const text = raw.trim()
  if (/^https?:\/\/(www\.)?canva\.link\//i.test(text))
    return { error: 'Ce lien est un lien court (canva.link). Ouvre-le dans ton navigateur, puis copie l’adresse complète qui commence par canva.com/design/…' }
  const m = text.match(/^https?:\/\/(?:www\.)?canva\.com\/design\/([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?(?:\/(view|edit|watch))?/i)
  if (!m) return { error: 'Ce n’est pas un lien de design Canva. Il doit ressembler à https://www.canva.com/design/…' }
  const [, id, token] = m
  // Ancien format sans jeton : /design/<id>/view ; le « view » n'est pas un jeton.
  const t = token && !/^(view|edit|watch)$/i.test(token) ? token : null
  const base = `https://www.canva.com/design/${id}${t ? '/' + t : ''}`
  return { url: text.split('#')[0], embedUrl: `${base}/view?embed` }
}

export function canvaEmbedUrl(url: string): string {
  const r = parseCanvaLink(url)
  return 'embedUrl' in r ? r.embedUrl : url
}
