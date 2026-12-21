// Modèle de projet « Business Plan » : les parties du dossier et de l'oral, avec dates et critères.
export type TemplateTask = {
  title: string
  block: string
  due: string // AAAA-MM-JJ (18 h, heure locale)
  priority?: 'high' | 'urgent'
  description?: string
  subtasks: string[]
  /** index des tâches du modèle dont celle-ci dépend */
  after?: number[]
}

export const TEMPLATE_PROJECT = {
  name: 'Business Plan',
  color: '#6366f1',
  description: 'Dossier écrit (rendu le 10 février) et soutenance orale (17 février).',
  start_date: '2027-01-04',
  end_date: '2027-02-17',
}

export const TEMPLATE_TASKS: TemplateTask[] = [
  { block: 'Cadrage', title: 'Cadrage : concept, nom provisoire, cible, rôles', due: '2027-01-08', priority: 'high',
    subtasks: ['Choisir le concept et le type d’offre', 'Trouver un nom provisoire', 'Définir la clientèle cible', 'Répartir les 5 blocs entre les membres', 'Remplir la carte d’identité du projet (onglet Dossier)'] },
  { block: 'Projet et marketing', title: 'Marketing : marché, concurrence, SWOT, plan d’actions', due: '2027-01-22',
    subtasks: ['Analyse du marché', 'Étude de la concurrence avec mappings', 'SWOT complet (macro et micro-économique)', 'Plan d’actions complet'] },
  { block: 'Projet et marketing', title: 'Executive summary et présentation du projet', due: '2027-02-05',
    subtasks: ['Résumer le projet clairement', 'Présenter les membres de l’équipe', 'Executive summary complet, placé au début du dossier'] },
  { block: 'Offre et branding', title: 'Offre : carte, décoration, ambiance, différenciation', due: '2027-01-22',
    subtasks: ['Cartes des mets, vins et boissons (principes de conception)', 'Décoration et ambiance adaptées à la cible', 'Éléments de différenciation face à la concurrence', 'Supports de vente attractifs'] },
  { block: 'Offre et branding', title: 'Branding : persona, tarifs, charte graphique, parcours client', due: '2027-01-29',
    subtasks: ['Politique tarifaire en ligne avec la cible', 'Persona en accord avec l’offre', 'Identités visuelle et expérientielle', 'Charte graphique expliquée', 'Parcours client'] },
  { block: 'Local et opérations', title: 'Local et équipements : choix, aménagement, travaux, chiffrage', due: '2027-01-22',
    subtasks: ['Choix et justification du local', 'Projection visuelle de l’aménagement', 'Estimation des travaux de réfection', 'Liste des équipements valorisée dans les investissements'] },
  { block: 'Local et opérations', title: 'Hygiène, sécurité, sourcing et RSE', due: '2027-02-03',
    subtasks: ['Marche en avant', 'Réglementation sécurité et PMR', 'Politique de sourcing avec exemples', 'Principes de la RSE'] },
  { block: 'RH et juridique', title: 'Management et RH : organigramme, fiches de poste, plannings', due: '2027-02-03',
    subtasks: ['Politique d’entreprise et stratégie de management', 'Organigramme clair', 'Fiches de poste', 'Plannings adaptés à l’activité', 'Masse salariale détaillée et réalisable'] },
  { block: 'RH et juridique', title: 'Montage juridique', due: '2027-02-03',
    subtasks: ['Forme juridique et répartition entre associés', 'Viabilité et pérennité du montage'] },
  { block: 'Finances', title: 'Finances : collecter les chiffres des autres blocs', due: '2027-01-22', priority: 'high',
    description: 'Chaque bloc remet ses chiffres au responsable des finances (onglet « Chiffres clés » du Dossier).',
    subtasks: ['Tarifs et ticket moyen (offre)', 'Investissements et travaux (local)', 'Masse salariale (RH)', 'Fonds de commerce, loyer, charges'] },
  { block: 'Finances', title: 'Finances : remplir et boucler la matrice BPF', due: '2027-02-03', priority: 'high', after: [9],
    subtasks: ['Chiffre d’affaires et fréquentation', 'Investissements et amortissements', 'Compte de résultat de la 1re année (mensuel)', 'Seuil de rentabilité et point mort', 'Plan de financement initial et à 3 ans', 'Plan de trésorerie et bilan prévisionnels', 'Perspectives de développement'] },
  { block: 'Dossier', title: 'Assemblage du dossier (32 pages maximum)', due: '2027-02-05', priority: 'high', after: [2, 6, 8, 10],
    subtasks: ['Page de garde', 'Remerciements', 'Sommaire', 'Renvois vers les annexes', 'Légendes et sources', 'Police et marges de reliure'] },
  { block: 'Dossier', title: 'Relecture, orthographe et mise en forme', due: '2027-02-09', priority: 'high', after: [11],
    subtasks: ['Chaque membre relit les parties des autres', 'Correction de l’orthographe et de la syntaxe', 'Impression et reliure'] },
  { block: 'Dossier', title: 'RENDU ÉCRIT', due: '2027-02-10', priority: 'urgent', after: [12], subtasks: ['Remettre le dossier'] },
  { block: 'Oral', title: 'Oral : construire le support visuel', due: '2027-02-12', priority: 'high',
    subtasks: ['Support clair et sans faute', 'Respect de la charte de la marque', 'Vidéos, QR codes', 'Répartir les parties entre les 5 membres'] },
  { block: 'Oral', title: 'Oral : répétitions chronométrées (20 minutes)', due: '2027-02-16', priority: 'high', after: [14],
    subtasks: ['Répétition 1', 'Répétition 2', 'Répétition générale', 'Préparer les réponses aux questions du jury (onglet Dossier)'] },
  { block: 'Oral', title: 'SOUTENANCE', due: '2027-02-17', priority: 'urgent', after: [15], subtasks: ['Soutenance orale'] },
]
