import { badgeText } from '../../lib/badges'

// Pastille rouge avec le nombre de nouveautés. Rien à zéro.
export default function Badge({ n, className = '' }: { n: number; className?: string }) {
  if (n <= 0) return null
  return (
    <span aria-label={`${n} nouveauté${n > 1 ? 's' : ''}`}
      className={'tnum inline-block min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white ' + className}>{badgeText(n)}</span>
  )
}
