import { useEffect, useState } from 'react'
import { Download, Monitor, Smartphone, X } from 'lucide-react'

const RELEASES = 'https://github.com/corentin5022/business-project/releases/latest'
const DOWNLOAD = RELEASES + '/download/'
const KEY = 'bp-install-dismissed'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Android / Chrome envoie cet événement très tôt : on le garde pour le bouton « Installer ».
let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    listeners.forEach((l) => l())
  })
}

type Kind = 'win' | 'mac' | 'android' | 'ios' | null

function detect(): Kind {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return 'ios' // iPad en mode « ordinateur »
  if (/Android/i.test(ua)) return 'android'
  if (/Windows/i.test(ua)) return 'win'
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac'
  return null
}

function alreadyInstalled(): boolean {
  if (window.desktop?.isDesktop) return true // dans l'appli de bureau
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

export default function InstallBanner() {
  const [, bump] = useState(0)
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(KEY) === '1' } catch { return false }
  })
  useEffect(() => {
    const l = () => bump((n) => n + 1)
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])

  const kind = detect()
  if (hidden || !kind || alreadyInstalled()) return null

  const close = () => {
    try { localStorage.setItem(KEY, '1') } catch { /* ignoré */ }
    setHidden(true)
  }
  const installPwa = async () => {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    deferred = null
    if (outcome === 'accepted') close()
    else bump((n) => n + 1)
  }

  const desktop = kind === 'win' || kind === 'mac'
  const href = kind === 'win' ? DOWNLOAD + 'Business-Project-win.exe' : DOWNLOAD + 'Business-Project-mac.dmg'
  const Icon = desktop ? Monitor : Smartphone

  let title = ''
  let text = ''
  if (kind === 'win') {
    title = 'Installe l’appli Windows'
    text = 'Elle reste ouverte en arrière-plan et t’envoie les notifications même navigateur fermé. Au premier lancement, Windows peut afficher un avertissement : clique sur « Informations complémentaires », puis « Exécuter quand même ».'
  } else if (kind === 'mac') {
    title = 'Installe l’appli Mac'
    text = 'Elle t’envoie les notifications même navigateur fermé. Au premier lancement : clic droit sur l’appli, puis « Ouvrir ».'
  } else if (kind === 'ios') {
    title = 'Ajoute l’appli à ton écran d’accueil'
    text = 'Touche le bouton Partager (le carré avec une flèche), puis « Sur l’écran d’accueil ». C’est nécessaire pour recevoir les notifications sur iPhone.'
  } else {
    title = 'Installe l’appli sur ton téléphone'
    text = deferred
      ? 'Un seul appui, et elle apparaît sur ton écran d’accueil avec ses notifications.'
      : 'Ouvre le menu du navigateur (les trois points), puis « Installer l’application ».'
  }

  return (
    <div className="card mb-4 flex items-start gap-3 p-4" role="note" data-install-banner>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{text}</p>
        {desktop && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <a href={href} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              <Download className="h-4 w-4" /> Télécharger pour {kind === 'win' ? 'Windows' : 'Mac'}
            </a>
            <a href={RELEASES} target="_blank" rel="noreferrer" className="text-sm text-slate-500 underline hover:text-slate-700 dark:text-slate-400">Autres téléchargements</a>
          </div>
        )}
        {kind === 'android' && deferred && (
          <button onClick={installPwa} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <Download className="h-4 w-4" /> Installer
          </button>
        )}
      </div>
      <button onClick={close} aria-label="Masquer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
