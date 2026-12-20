import { supabase } from './supabase'

async function call(body: Record<string, string>): Promise<void> {
  const { error } = await supabase.functions.invoke('reset-password', { body })
  if (!error) return
  // Les erreurs « métier » (code faux, etc.) arrivent dans le corps de la réponse
  const ctx = (error as { context?: Response }).context
  if (ctx && typeof ctx.json === 'function') {
    const data = await ctx.json().catch(() => null)
    if (data?.error) throw new Error(String(data.error))
  }
  throw new Error('Impossible de joindre le serveur. Réessaie dans un instant.')
}

/** Envoie un code à 8 chiffres par e-mail (réponse identique si le compte n'existe pas). */
export const requestPasswordReset = (email: string) => call({ action: 'request', email })

/** Vérifie le code et change le mot de passe. */
export const confirmPasswordReset = (email: string, code: string, password: string) =>
  call({ action: 'confirm', email, code, password })

/** Garde uniquement les chiffres, 8 au plus (le code peut être collé avec des espaces). */
export const cleanResetCode = (s: string) => s.replace(/\D/g, '').slice(0, 8)
