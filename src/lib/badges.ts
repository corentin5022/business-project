// Pastilles rouges : à quelle section appartient une page, et comment additionner les nouveautés.
export const SEEN_SECTIONS = ['actualite', 'taches', 'calendrier', 'idees', 'fichiers', 'notes', 'equipe'] as const
export type SeenSection = (typeof SEEN_SECTIONS)[number]

const PAGES: [string, SeenSection][] = [
  ['/actualite', 'actualite'], ['/mes-taches', 'taches'], ['/calendrier', 'calendrier'], ['/idees', 'idees'],
  ['/fichiers', 'fichiers'], ['/notes', 'notes'], ['/equipe', 'equipe'],
]

/** La section que cette page fait passer en « vue », ou null. */
export function sectionOfPage(pathname: string): SeenSection | null {
  return PAGES.find(([to]) => pathname === to || pathname.startsWith(to + '/'))?.[1] ?? null
}

/** Nombre de nouveautés d'un onglet : les messages pour le chat, sinon la section de la page. */
export function countFor(to: string, sections: ReadonlyMap<string, number>, messages: number): number {
  if (to === '/chat') return messages
  const s = sectionOfPage(to)
  return s ? sections.get(s) ?? 0 : 0
}

export const sumFor = (pages: { to: string }[], sections: ReadonlyMap<string, number>, messages: number) =>
  pages.reduce((n, p) => n + countFor(p.to, sections, messages), 0)

export const badgeText = (n: number) => (n > 99 ? '99+' : String(n))
