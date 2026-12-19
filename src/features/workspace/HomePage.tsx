import { useProfile } from '../../hooks/useData'

export default function HomePage() {
  const { data: profile } = useProfile()
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Bonjour {profile?.first_name} 👋</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Ton espace est prêt. Les projets, tâches et le reste arrivent aux prochaines étapes.
      </p>
    </div>
  )
}
