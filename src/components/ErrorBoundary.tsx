import { Component, type ReactNode } from 'react'
import { primaryBtn } from '../lib/ui'

// Filet de sécurité : si une page plante, on affiche un message au lieu d'un écran blanc.
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) { console.error(error) }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-6 text-center text-slate-900 shadow dark:bg-slate-800 dark:text-slate-100">
        <p className="text-lg font-semibold">Cette page a rencontré un problème.</p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Tes données sont en sécurité. Recharge la page ; si ça recommence, va à l’accueil.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button className={primaryBtn} onClick={() => location.reload()}>Recharger</button>
          <a className="self-center text-sm text-indigo-600 underline dark:text-indigo-300" href="#/" onClick={() => this.setState({ failed: false })}>Aller à l’accueil</a>
        </div>
      </div>
    )
  }
}
