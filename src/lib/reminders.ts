// Raccourcis de rappel : « dans 1 h » et « demain à 9 h » (heure locale de l'appareil).
export const inOneHour = (now: Date = new Date()) => new Date(now.getTime() + 3600_000)
export function tomorrowAtNine(now: Date = new Date()): Date {
  const d = new Date(now)
  d.setDate(d.getDate() + 1)
  d.setHours(9, 0, 0, 0)
  return d
}
/** Valeur pour un champ « datetime-local » (AAAA-MM-JJTHH:MM, heure locale). */
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
