/* eslint-disable @typescript-eslint/no-explicit-any */
import { lazy, type ComponentType } from 'react'

const FLAG = 'bp-chunk-reload'

/**
 * Comme React.lazy, mais si le fichier de la page n'existe plus (l'appli a été mise à jour
 * pendant que l'onglet était ouvert), recharge la page une seule fois au lieu de planter.
 */
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await load()
      try { sessionStorage.removeItem(FLAG) } catch { /* ignoré */ }
      return mod
    } catch (err) {
      let already = true
      try { already = sessionStorage.getItem(FLAG) === '1'; if (!already) sessionStorage.setItem(FLAG, '1') } catch { /* ignoré */ }
      if (!already) { window.location.reload(); return new Promise<never>(() => {}) }
      throw err
    }
  })
}
