import { embedUrl, linkKind } from '../../lib/quickLinks'
import { FileGlyph, LINK_META } from '../files/fileKinds'
import { LINK_MIME } from '../../lib/drive'

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

// Carte d'un raccourci dans le fil : aperçu quand le site le permet, puis le bouton pour y aller.
export default function LinkPreview({ url, name }: { url: string; name?: string | null }) {
  const kind = linkKind(url)
  const frame = embedUrl(url)
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      {frame && (
        <div className="relative aspect-video bg-slate-100 dark:bg-slate-900">
          <iframe src={frame} title={`Aperçu : ${name || host(url)}`} loading="lazy" allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
            className="absolute inset-0 h-full w-full border-0" />
        </div>
      )}
      <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 transition hover:bg-slate-50 dark:hover:bg-white/5">
        <FileGlyph mime={LINK_MIME} name={name ?? ''} url={url} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name || LINK_META[kind].label}</span>
          <span className="block truncate text-xs text-slate-400">{host(url)}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-indigo-600 dark:text-indigo-300">Ouvrir ↗</span>
      </a>
    </div>
  )
}
