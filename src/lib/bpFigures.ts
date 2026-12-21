// Chiffres clés partagés : chacun renseigne ses données, le responsable des finances s'en sert pour la matrice BPF.
export type Figure = { key: string; label: string; unit: string; owner: string }
export const FIGURES: Figure[] = [
  { key: 'ticket', label: 'Ticket moyen TTC', unit: '€', owner: 'Offre et branding' },
  { key: 'couverts_midi', label: 'Couverts moyens par service du midi', unit: 'couverts', owner: 'Offre et branding' },
  { key: 'couverts_soir', label: 'Couverts moyens par service du soir', unit: 'couverts', owner: 'Offre et branding' },
  { key: 'jours', label: 'Jours d’ouverture par an', unit: 'jours', owner: 'Local et opérations' },
  { key: 'surface', label: 'Surface totale', unit: 'm²', owner: 'Local et opérations' },
  { key: 'loyer', label: 'Loyer mensuel HT', unit: '€', owner: 'Local et opérations' },
  { key: 'fonds', label: 'Prix du fonds de commerce', unit: '€', owner: 'Local et opérations' },
  { key: 'travaux', label: 'Travaux d’aménagement', unit: '€', owner: 'Local et opérations' },
  { key: 'equipements', label: 'Équipements et matériel', unit: '€', owner: 'Local et opérations' },
  { key: 'masse_salariale', label: 'Masse salariale annuelle chargée', unit: '€', owner: 'RH et juridique' },
  { key: 'effectif', label: 'Effectif (équivalents temps plein)', unit: 'personnes', owner: 'RH et juridique' },
  { key: 'capital', label: 'Capital social et apports', unit: '€', owner: 'RH et juridique' },
  { key: 'emprunt', label: 'Emprunt bancaire', unit: '€', owner: 'Finances' },
  { key: 'taux_emprunt', label: 'Taux de l’emprunt', unit: '%', owner: 'Finances' },
  { key: 'duree_emprunt', label: 'Durée de l’emprunt', unit: 'ans', owner: 'Finances' },
]

const n = (v: string | undefined) => { const x = Number((v ?? '').replace(',', '.')); return Number.isFinite(x) && (v ?? '').trim() !== '' ? x : null }

export function estimates(v: Record<string, string>) {
  const ticket = n(v.ticket), midi = n(v.couverts_midi) ?? 0, soir = n(v.couverts_soir) ?? 0, jours = n(v.jours)
  const ca = ticket !== null && jours !== null && midi + soir > 0 ? Math.round((midi + soir) * ticket * jours) : null
  const invest = ['fonds', 'travaux', 'equipements'].map((k) => n(v[k])).filter((x): x is number => x !== null)
  const investissements = invest.length ? invest.reduce((a, b) => a + b, 0) : null
  const salaires = n(v.masse_salariale)
  const part = ca && salaires !== null && ca > 0 ? Math.round((salaires / (ca / 1.1)) * 100) : null // CA HT approx. (TVA restauration 10 %)
  const loyerAnn = n(v.loyer) !== null ? (n(v.loyer) as number) * 12 : null
  return { ca, investissements, partSalaires: part, loyerAnnuel: loyerAnn }
}
export const fmtEuro = (x: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(x) + ' €'

export const CARD_FIELDS: { section: string; fields: { key: string; label: string; hint?: string; multiline?: boolean }[] }[] = [
  { section: 'Le projet', fields: [
    { key: 'nom', label: 'Nom provisoire du projet' },
    { key: 'concept', label: 'Présentation du concept et du type d’offre', hint: 'Menu fixe ou à choix, carte, à l’ardoise…', multiline: true },
    { key: 'localisation', label: 'Localisation envisagée', hint: 'Ville, quartier, rue…' },
    { key: 'marche', label: 'Marché visé', multiline: true },
    { key: 'clientele', label: 'Clientèles ciblées', multiline: true },
  ] },
  { section: 'Le local', fields: [
    { key: 'local_identifie', label: 'Le local est-il identifié ?' },
    { key: 'superficie', label: 'Superficie totale', hint: 'Intérieur, terrasse, salle, cuisine, annexes…' },
    { key: 'fonds', label: 'Prix du fonds de commerce' },
    { key: 'loyer', label: 'Loyer' },
    { key: 'reprise', label: 'Si reprise : CA HT annuel actuel, prix moyen midi / soir, couverts, ticket moyen', multiline: true },
    { key: 'energie', label: 'Charges d’énergie', hint: 'Gaz, électricité, eau (mensuel ou annuel)' },
  ] },
  { section: 'Les produits', fields: [
    { key: 'produits', label: 'Types de produits utilisés', multiline: true },
    { key: 'sourcing', label: 'Sourcés comment ?', multiline: true },
    { key: 'cuisson', label: 'Modes de cuisson' },
  ] },
  { section: 'Dates et périodes', fields: [
    { key: 'ouverture', label: 'Date d’ouverture et exercice comptable' },
    { key: 'periodes', label: 'Périodes d’ouverture', hint: 'Midi ? Soir ? Continu ?' },
    { key: 'fermetures', label: 'Fermeture hebdomadaire et fermetures annuelles' },
    { key: 'particularites', label: 'Particularités du projet', multiline: true },
  ] },
  { section: 'Prévisions des tarifs de vente', fields: [
    { key: 'tarifs_menus', label: 'Tarifs TTC du ou des menus' },
    { key: 'tarifs_carte', label: 'Fourchette de tarifs à la carte', hint: 'Entrées, plats, desserts' },
    { key: 'tarifs_boissons', label: 'Fourchette de tarifs des boissons', hint: 'Vins, accords, softs, boissons chaudes' },
  ] },
]
