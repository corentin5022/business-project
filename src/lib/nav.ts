// Organisation du menu : chaque entrée regroupe des pages présentées en onglets.
export type Tab = { to: string; label: string }

export const SECTIONS = {
  accueil: [{ to: '/', label: 'Accueil' }, { to: '/actualite', label: 'Actualité' }],
  calendrier: [{ to: '/calendrier', label: 'Calendrier' }, { to: '/gantt', label: 'Gantt' }],
  chat: [{ to: '/chat', label: 'Discussions' }, { to: '/idees', label: 'Idées' }],
  fichiers: [{ to: '/fichiers', label: 'Fichiers' }, { to: '/notes', label: 'Notes' }],
  equipe: [{ to: '/equipe', label: 'Équipe' }, { to: '/bilan', label: 'Bilan' }, { to: '/corbeille', label: 'Corbeille' }],
} satisfies Record<string, Tab[]>

/** Vrai si l'adresse courante est cette page (ou l'une de ses sous-pages). */
export const isOn = (pathname: string, to: string) => pathname === to || (to !== '/' && pathname.startsWith(to + '/'))

/** Les onglets à afficher au-dessus de la page courante, ou null. */
export function sectionTabs(pathname: string): Tab[] | null {
  return Object.values(SECTIONS).find((tabs) => tabs.some((t) => isOn(pathname, t.to))) ?? null
}

/** Le projet qui accueille le Dossier BP : « Business Project » ou « Business Plan ». */
export function bpProject<P extends { name: string; created_at?: string; archived_at?: string | null }>(projects: P[]): P | undefined {
  const found = projects.filter((p) => /business\s*(project|plan)/i.test(p.name))
  const age = (p: P) => (p.archived_at ? '1' : '0') + (p.created_at ?? '') // actif d'abord, puis le plus ancien
  return found.sort((a, b) => age(a).localeCompare(age(b)))[0]
}
