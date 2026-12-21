// Raccourcis clavier : « g » puis une lettre pour aller quelque part, « ? » pour la liste.
export const GO_SHORTCUTS: { key: string; to: string; label: string }[] = [
  { key: 'a', to: '/', label: 'Accueil' },
  { key: 'n', to: '/actualite', label: 'Actualité' },
  { key: 't', to: '/mes-taches', label: 'Mes tâches' },
  { key: 'c', to: '/calendrier', label: 'Calendrier' },
  { key: 'p', to: '/gantt', label: 'Planning (Gantt)' },
  { key: 'm', to: '/chat', label: 'Messages (chat)' },
  { key: 'o', to: '/notes', label: 'Notes' },
  { key: 'f', to: '/fichiers', label: 'Fichiers' },
  { key: 'e', to: '/equipe', label: 'Équipe' },
  { key: 'i', to: '/idees', label: 'Boîte à idées' },
  { key: 'd', to: '/dossier', label: 'Dossier Business Plan' },
  { key: 'b', to: '/bilan', label: 'Bilan' },
  { key: 'r', to: '/corbeille', label: 'Corbeille' },
  { key: 'u', to: '/profil', label: 'Mon profil' },
]

export const goTarget = (key: string) => GO_SHORTCUTS.find((s) => s.key === key.toLowerCase())?.to ?? null

/** Vrai si la touche est tapée dans un champ de saisie (on ne déclenche alors aucun raccourci). */
export function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}
