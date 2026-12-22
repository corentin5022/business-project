// Écrit dans la base et prévient la personne si ça n'a pas marché (au lieu d'un échec silencieux).
import { frenchError } from './errors'

export const WRITE_ERROR = 'bp-write-error'

export function reportError(message: string) {
  window.dispatchEvent(new CustomEvent(WRITE_ERROR, { detail: frenchError(message) }))
}

export async function tryWrite(request: PromiseLike<{ error: { message: string } | null }>): Promise<boolean> {
  try {
    const { error } = await request
    if (error) { reportError(error.message); return false }
    return true
  } catch (e) {
    reportError((e as Error).message)
    return false
  }
}
