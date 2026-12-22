import { ClipboardList, File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText, FileType2, Film, Folder, Link2, Music, Palette, Presentation, type LucideIcon } from 'lucide-react'
import { linkKind, type LinkKind } from '../../lib/quickLinks'
import { LINK_MIME } from '../../lib/drive'

export type Kind = 'link' | 'image' | 'pdf' | 'doc' | 'sheet' | 'slides' | 'archive' | 'video' | 'audio' | 'text' | 'other'

export function kindOf(mime: string | null, name: string): Kind {
  const n = name.toLowerCase()
  if (mime === LINK_MIME) return 'link'
  if (mime?.startsWith('image/')) return 'image'
  if (mime === 'application/pdf' || n.endsWith('.pdf')) return 'pdf'
  if (/\.(docx?|odt|rtf)$/.test(n)) return 'doc'
  if (/\.(xlsx?|ods)$/.test(n)) return 'sheet'
  if (/\.(pptx?|odp|key)$/.test(n)) return 'slides'
  if (/\.(zip|rar|7z|tar|gz)$/.test(n)) return 'archive'
  if (mime?.startsWith('video/')) return 'video'
  if (mime?.startsWith('audio/')) return 'audio'
  if (mime?.startsWith('text/') || /\.(txt|md|csv|json|xml|log)$/.test(n)) return 'text'
  return 'other'
}

export const KIND_META: Record<Kind, { label: string; Icon: LucideIcon; color: string }> = {
  link: { label: 'Lien', Icon: Link2, color: '#4f46e5' },
  image: { label: 'Image', Icon: FileImage, color: '#0d9488' },
  pdf: { label: 'PDF', Icon: FileType2, color: '#dc2626' },
  doc: { label: 'Document Word', Icon: FileText, color: '#2563eb' },
  sheet: { label: 'Tableur', Icon: FileSpreadsheet, color: '#16a34a' },
  slides: { label: 'Présentation', Icon: Presentation, color: '#ea580c' },
  archive: { label: 'Archive', Icon: FileArchive, color: '#a16207' },
  video: { label: 'Vidéo', Icon: Film, color: '#7c3aed' },
  audio: { label: 'Audio', Icon: Music, color: '#db2777' },
  text: { label: 'Texte', Icon: FileText, color: '#64748b' },
  other: { label: 'Fichier', Icon: FileIcon, color: '#64748b' },
}

// Un raccourci prend l'icône de l'endroit où il emmène.
export const LINK_META: Record<LinkKind, { label: string; Icon: LucideIcon; color: string }> = {
  canva: { label: 'Canva', Icon: Palette, color: '#0891b2' },
  doc: { label: 'Document partagé', Icon: FileText, color: '#2563eb' },
  sheet: { label: 'Excel / tableur partagé', Icon: FileSpreadsheet, color: '#16a34a' },
  slides: { label: 'Présentation partagée', Icon: Presentation, color: '#ea580c' },
  form: { label: 'Formulaire', Icon: ClipboardList, color: '#7c3aed' },
  drive: { label: 'Dossier partagé', Icon: Folder, color: '#ca8a04' },
  other: KIND_META.link,
}

export const metaOf = (f: { mime_type: string | null; name: string; url?: string | null }) =>
  f.url ? LINK_META[linkKind(f.url)] : KIND_META[kindOf(f.mime_type, f.name)]

export function FileGlyph({ mime, name, url, size = 40 }: { mime: string | null; name: string; url?: string | null; size?: number }) {
  const { Icon, color } = metaOf({ mime_type: mime, name, url })
  return (
    <span className="grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, background: color + '22', color }}>
      <Icon size={Math.round(size * 0.55)} />
    </span>
  )
}
