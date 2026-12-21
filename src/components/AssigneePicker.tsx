// Choix rapide des responsables : un clic sur un prénom l'ajoute ou le retire.
export default function AssigneePicker({ people, value, onChange, meId }: {
  people: { id: string; name: string }[]; value: string[]; onChange: (ids: string[]) => void; meId: string
}) {
  const sorted = [...people].sort((a, b) => (a.id === meId ? -1 : b.id === meId ? 1 : a.name.localeCompare(b.name, 'fr')))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Responsables">
      {sorted.map((p) => {
        const on = value.includes(p.id)
        return (
          <button type="button" key={p.id} onClick={() => toggle(p.id)} aria-pressed={on}
            className={'rounded-full border px-2.5 py-0.5 text-sm transition ' + (on ? 'border-indigo-500 bg-indigo-600 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-white/10')}>
            {p.id === meId ? 'Moi' : p.name}
          </button>
        )
      })}
    </div>
  )
}
