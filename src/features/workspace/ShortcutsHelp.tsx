import Modal from '../../components/ui/Modal'
import { GO_SHORTCUTS } from '../../lib/shortcuts'

const K = ({ children }: { children: string }) => <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-xs font-medium dark:border-slate-600 dark:bg-slate-800">{children}</kbd>

export default function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Raccourcis clavier" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Ils ne marchent pas quand tu écris dans un champ de texte.</p>
      <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {GO_SHORTCUTS.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-2"><span>{s.label}</span><span className="flex items-center gap-1"><K>g</K><span className="text-xs text-slate-400">puis</span><K>{s.key}</K></span></li>
        ))}
        <li className="flex items-center justify-between gap-2"><span>Nouvelle tâche</span><K>n</K></li>
        <li className="flex items-center justify-between gap-2"><span>Rechercher</span><K>Ctrl K</K></li>
        <li className="flex items-center justify-between gap-2"><span>Cette liste</span><K>?</K></li>
      </ul>
    </Modal>
  )
}
