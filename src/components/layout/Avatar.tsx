import type { Profile } from '../../lib/types'

// Une couleur douce par personne (stable) : on reconnaît chacun d'un coup d'œil.
const TONES = [
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/25 dark:text-rose-200',
  'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-200',
  'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/25 dark:text-fuchsia-200',
]
const tone = (key: string) => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TONES[h % TONES.length] }

export default function Avatar({ profile, size = 36 }: { profile: Profile | null | undefined; size?: number }) {
  const initials = ((profile?.first_name?.[0] ?? '') + (profile?.last_name?.[0] ?? '')).toUpperCase() || '?'
  if (profile?.avatar_url)
    return <img src={profile.avatar_url} alt="" style={{ width: size, height: size }} className="rounded-full object-cover" />
  return (
    <div style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38) }} title={`${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim()}
      className={'flex shrink-0 items-center justify-center rounded-full font-semibold ' + tone(profile?.id ?? initials)}>
      {initials}
    </div>
  )
}
