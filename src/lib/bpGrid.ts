// Grilles de notation de l'épreuve Business Plan (écrit et oral), pour s'auto-évaluer.
export type GridKind = 'ecrit' | 'oral'
export type Criterion = { key: string; label: string; max: number; part: 'fond' | 'forme'; hint: string }

export const ECRIT: Criterion[] = [
  { key: 'projet', label: 'Le projet', max: 10, part: 'fond', hint: 'Résumé clair, membres présentés, executive summary complet' },
  { key: 'marketing', label: 'Analyse marketing et plan d’actions', max: 10, part: 'fond', hint: 'Marché, concurrence avec mappings, SWOT complet, plan d’actions' },
  { key: 'offre', label: 'L’offre', max: 20, part: 'fond', hint: 'Cartes, décoration et ambiance, matériels, originalité, supports de vente' },
  { key: 'branding', label: 'Positionnement et branding', max: 20, part: 'fond', hint: 'Tarifs, persona, identités visuelle et expérientielle, charte, parcours client' },
  { key: 'hygiene', label: 'Hygiène, sécurité, sourcing et RSE', max: 10, part: 'fond', hint: 'Marche en avant, sécurité, PMR, sourcing, RSE' },
  { key: 'rh', label: 'Management opérationnel et GRH', max: 10, part: 'fond', hint: 'Politique d’entreprise, management, organigramme, fiches de poste, plannings, masse salariale' },
  { key: 'local', label: 'Local et équipements', max: 20, part: 'fond', hint: 'Emplacement, projection d’aménagement, travaux, équipements valorisés' },
  { key: 'financier', label: 'Montage juridique et financier', max: 20, part: 'fond', hint: 'Forme juridique, investissements, financement, CA, résultat, seuil de rentabilité, trésorerie, 3 ans' },
  { key: 'execsum', label: 'Executive summary', max: 10, part: 'forme', hint: 'Présent, complet, bien placé dans le dossier' },
  { key: 'presentation', label: 'Présentation générale', max: 20, part: 'forme', hint: 'Clair, aéré, bien ordonné, légendes et sources' },
  { key: 'consignes', label: 'Respect des consignes d’élaboration', max: 20, part: 'forme', hint: 'Page de garde, remerciements, sommaire, 32 pages, police, marges, renvois' },
  { key: 'rendu', label: 'Rendu professionnel', max: 20, part: 'forme', hint: 'Illustrations adaptées, charte de l’enseigne, sources, vocabulaire correct' },
]

export const ORAL: Criterion[] = [
  { key: 'concept', label: 'Concept et acteurs', max: 10, part: 'fond', hint: 'Concept clair, membres présentés, cohérent avec l’écrit' },
  { key: 'offre', label: 'Offre', max: 10, part: 'fond', hint: 'Cartes, décoration, différenciation, alignement avec l’écrit' },
  { key: 'market', label: 'Market mix', max: 10, part: 'fond', hint: 'Marché, zones de chalandise, concurrence, plan de communication' },
  { key: 'operations', label: 'Mise en œuvre opérationnelle', max: 20, part: 'fond', hint: 'Local, sourcing, RH, RSE, hygiène et sécurité' },
  { key: 'juridique', label: 'Montage juridique', max: 10, part: 'fond', hint: 'Montage présenté et aligné avec l’écrit' },
  { key: 'financier', label: 'Crédibilité financière', max: 20, part: 'fond', hint: 'Données alignées, situation viable, ratios, rentabilité et croissance à 3 ans' },
  { key: 'argumentation', label: 'Argumentation et crédibilité professionnelle', max: 40, part: 'fond', hint: 'Réponses construites et illustrées, dossier maîtrisé par tous les membres' },
  { key: 'equilibre', label: 'Équilibre de la présentation', max: 10, part: 'forme', hint: 'Temps de parole équilibré, bonne répartition, 20 minutes respectées' },
  { key: 'originalite', label: 'Originalité', max: 20, part: 'forme', hint: 'Travail créatif, présentation rythmée, souvenir durable' },
  { key: 'expression', label: 'Expression orale', max: 10, part: 'forme', hint: 'Clair, structuré, concis, tout le monde s’exprime, ton cordial' },
  { key: 'commercial', label: 'Profil commercial', max: 10, part: 'forme', hint: 'Compétences commerciales, concept valorisé, vocabulaire professionnel' },
  { key: 'support', label: 'Support visuel', max: 20, part: 'forme', hint: 'Clair, sans faute, charte de la marque, moyens modernes (vidéos, QR codes)' },
]

export const GRIDS: Record<GridKind, Criterion[]> = { ecrit: ECRIT, oral: ORAL }
export const MALUS_MAX: Record<GridKind, number> = { ecrit: 40, oral: 20 }
export const BONUS_POINTS = 10
export const MALUS_LABEL: Record<GridKind, string> = { ecrit: 'Malus orthographe et syntaxe', oral: 'Malus posture professionnelle' }

const num = (v: string | undefined) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function totals(kind: GridKind, values: Record<string, string>) {
  const grid = GRIDS[kind]
  const sum = (part: 'fond' | 'forme') => grid.filter((c) => c.part === part).reduce((s, c) => s + clamp(num(values[c.key]), 0, c.max), 0)
  const fond = sum('fond'), forme = sum('forme')
  const bonus = num(values.bonus) >= BONUS_POINTS ? BONUS_POINTS : 0
  const malus = clamp(num(values.malus), 0, MALUS_MAX[kind])
  const total = Math.max(0, fond + forme + bonus - malus)
  return { fond, forme, bonus, malus, total, outOf20: Math.round((total / 10) * 10) / 10 }
}

/** Critères où il reste le plus de points à gagner (les plus gros écarts d'abord). */
export function biggestGaps(kind: GridKind, values: Record<string, string>, n = 3) {
  return GRIDS[kind]
    .map((c) => ({ ...c, score: clamp(num(values[c.key]), 0, c.max) }))
    .map((c) => ({ ...c, gap: c.max - c.score }))
    .filter((c) => c.gap > 0)
    .sort((a, b) => b.gap - a.gap || b.max - a.max)
    .slice(0, n)
}
