import { File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText, FileType2, Film, Link2, Music, Presentation, type LucideIcon } from 'lucide-react'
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

export function FileGlyph({ mime, name, size = 40 }: { mime: string | null; name: string; size?: number }) {
  const { Icon, color } = KIND_META[kindOf(mime, name)]
  return (
    <span className="grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, background: color + '22', color }}>
      <Icon size={Math.round(size * 0.55)} />
    </span>
  )
}
