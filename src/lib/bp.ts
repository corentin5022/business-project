// Dates et consignes du Business Project 2026-2027 (fournies par l'école).
export const BP_DATES = { start: '2027-01-04', written: '2027-02-10', defense: '2027-02-17' }

const TZ = 'Europe/Paris'
const dayKey = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: TZ })

/** Nombre de jours (calendaires, heure de Paris) entre aujourd'hui et une date AAAA-MM-JJ. Négatif si passée. */
export function daysUntil(target: string, now: Date = new Date()): number {
  const a = Date.parse(dayKey(now) + 'T12:00:00Z')
  const b = Date.parse(target + 'T12:00:00Z')
  return Math.round((b - a) / 864e5)
}

export function countdownLabel(days: number): string {
  if (days < 0) return 'passé'
  if (days === 0) return 'c’est aujourd’hui'
  if (days === 1) return 'demain'
  return `dans ${days} jours`
}

export type CheckItem = { key: string; label: string }
export const WRITTEN_CHECKS: CheckItem[] = [
  { key: 'w-cover', label: 'Page de garde adaptée au projet' },
  { key: 'w-thanks', label: 'Remerciements suffisamment complets' },
  { key: 'w-toc', label: 'Sommaire clair' },
  { key: 'w-pages', label: 'Dossier principal de 32 pages maximum' },
  { key: 'w-font', label: 'Texte en police type Times New Roman 12' },
  { key: 'w-margins', label: 'Marges gauche et droite prévues pour la reliure' },
  { key: 'w-annex', label: 'Renvois vers les annexes clairs' },
  { key: 'w-exec', label: 'Executive summary complet, placé au début du dossier' },
  { key: 'w-legend', label: 'Documents légendés et sources citées' },
  { key: 'w-proof', label: 'Dossier relu et corrigé (orthographe et syntaxe)' },
  { key: 'w-print', label: 'Impression et reliure faites' },
]
export const ORAL_CHECKS: CheckItem[] = [
  { key: 'o-support', label: 'Support visuel clair, sans faute, à l’image de la marque' },
  { key: 'o-split', label: 'Parties de l’oral réparties entre les 5 membres' },
  { key: 'o-timing', label: 'Présentation chronométrée à 20 minutes' },
  { key: 'o-align', label: 'Oral aligné avec l’écrit (concept, offre, chiffres)' },
  { key: 'o-questions', label: 'Questions du jury préparées par thème' },
  { key: 'o-all', label: 'Chacun maîtrise l’ensemble du dossier' },
  { key: 'o-outfit', label: 'Tenue et posture adaptées au concept' },
]

export function checkProgress(items: CheckItem[], values: Record<string, string>) {
  const done = items.filter((i) => values[i.key] === '1').length
  return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 }
}
