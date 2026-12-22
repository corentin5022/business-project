import { parseCanvaLink } from './canva'

// Devine le type d'un raccourci d'après son adresse, pour afficher la bonne icône.
export type LinkKind = 'canva' | 'doc' | 'sheet' | 'slides' | 'form' | 'drive' | 'other'

export function linkKind(url: string): LinkKind {
  let u: URL
  try { u = new URL(url) } catch { return 'other' }
  const host = u.hostname.toLowerCase(), path = u.pathname.toLowerCase()
  const on = (domain: string) => host === domain || host.endsWith('.' + domain)
  if (on('canva.com') || on('canva.link')) return 'canva'
  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return 'sheet'
    if (path.startsWith('/presentation')) return 'slides'
    if (path.startsWith('/forms')) return 'form'
    return 'doc'
  }
  if (host === 'forms.gle') return 'form'
  if (host === 'sheets.google.com' || host === 'excel.cloud.microsoft') return 'sheet'
  // Liens de partage Microsoft : « /:x:/ » = Excel, « /:w:/ » = Word, « /:p:/ » = PowerPoint
  if (on('sharepoint.com') || host === '1drv.ms' || on('onedrive.live.com')) {
    if (path.includes('/:x:/') || path.startsWith('/x/') || /\.xlsx?$/.test(path)) return 'sheet'
    if (path.includes('/:w:/') || path.startsWith('/w/') || /\.docx?$/.test(path)) return 'doc'
    if (path.includes('/:p:/') || path.startsWith('/p/') || /\.pptx?$/.test(path)) return 'slides'
    return 'drive'
  }
  if (host === 'drive.google.com') return 'drive'
  return 'other'
}

// Modèles proposés quand on ajoute un raccourci.
export const PRESETS = [
  { button: 'Canva', name: 'Canva', url: 'https://www.canva.com/', hint: 'Laisse cette adresse pour ouvrir Canva, ou colle le lien de votre design (dans Canva : « Partager » puis « Copier le lien »).' },
  { button: 'Document partagé', name: 'Document partagé', url: '', hint: 'Dans Google Docs ou Word en ligne : « Partager », autorise la modification, puis « Copier le lien ».' },
  { button: 'Excel partagé', name: 'Excel partagé', url: '', hint: 'Dans Excel en ligne ou Google Sheets : « Partager », autorise la modification, puis « Copier le lien ».' },
] as const

export const DEFAULT_HINT = 'Colle l’adresse copiée depuis la barre du navigateur (Canva, Google Drive, YouTube…).'

// Adresse à mettre dans un cadre d'aperçu, quand le site le permet (sinon null : on affiche une simple carte).
export function embedUrl(url: string): string | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  const canva = parseCanvaLink(url)
  if ('embedUrl' in canva) return canva.embedUrl
  const g = host === 'docs.google.com' && u.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]{10,})/)
  if (g) return `https://docs.google.com/${g[1]}/d/${g[2]}/preview`
  const d = host === 'drive.google.com' && u.pathname.match(/^\/file\/d\/([\w-]{10,})/)
  if (d) return `https://drive.google.com/file/d/${d[1]}/preview`
  const yt = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' && u.pathname === '/watch' ? u.searchParams.get('v') : null
  return yt && /^[\w-]{11}$/.test(yt) ? `https://www.youtube-nocookie.com/embed/${yt}` : null
}

// Premier lien écrit dans un message.
export const firstUrl = (text: string) => text.match(/https?:\/\/[^\s<>"]+/)?.[0].replace(/[).,;!?]+$/, '') ?? null
