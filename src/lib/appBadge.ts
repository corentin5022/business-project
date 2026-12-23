// Le nombre de nouveautés sur l'icône de l'appli (téléphone, appli installée, ou barre des tâches Windows).
import { badgeText } from './badges'

/** Petite pastille rouge dessinée à la main : Windows n'affiche qu'une image sur son icône. */
function overlayImage(n: number): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const g = canvas.getContext('2d')
  if (!g) return null
  g.fillStyle = '#dc2626'
  g.beginPath(); g.arc(16, 16, 16, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#fff'
  const text = badgeText(n)
  g.font = `bold ${text.length > 2 ? 15 : text.length > 1 ? 19 : 23}px sans-serif`
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(text, 16, 17)
  return canvas.toDataURL('image/png')
}

export function setAppBadge(n: number) {
  if (window.desktop) { window.desktop.setBadge?.(n, n > 0 ? overlayImage(n) : null); return } // absent d'une ancienne version
  if (!('setAppBadge' in navigator)) return // navigateur sans cette fonction
  void (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {})
}
