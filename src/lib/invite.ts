// Invitation par lien : le code voyage après le « # » de l'adresse, une partie qui n'est jamais envoyée au serveur.
const KEY = 'bp-invite'
export const SITE_URL = 'https://business-project-two-pi.vercel.app'

export const cleanCode = (raw: string) => (/^[A-Za-z0-9]{4,32}$/.test(raw.trim()) ? raw.trim().toUpperCase() : '')
export const inviteLink = (code: string) => `${SITE_URL}/#/rejoindre/${code}`
export const inviteMessage = (space: string, code: string) =>
  `Rejoins notre équipe « ${space} » sur Business Project 👋\n1. Ouvre ce lien : ${inviteLink(code)}\n2. Crée ton compte.\n3. Appuie sur « Rejoindre » : le code ${code} est déjà rempli.`

// Retenu le temps de créer son compte, puis oublié dès que la personne a un espace.
export function rememberInvite(raw: string) {
  const code = cleanCode(raw)
  if (code) localStorage.setItem(KEY, code)
}
export const pendingInvite = () => cleanCode(localStorage.getItem(KEY) ?? '')
export const forgetInvite = () => localStorage.removeItem(KEY)
