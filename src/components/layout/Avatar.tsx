import type { Profile } from '../../lib/types'

export default function Avatar({ profile, size = 36 }: { profile: Profile | null | undefined; size?: number }) {
  const initials = ((profile?.first_name?.[0] ?? '') + (profile?.last_name?.[0] ?? '')).toUpperCase() || '?'
  if (profile?.avatar_url)
    return <img src={profile.avatar_url} alt="" style={{ width: size, height: size }} className="rounded-full object-cover" />
  return (
    <div style={{ width: size, height: size }}
      className="flex items-center justify-center rounded-full bg-indigo-100 text-sm font-medium text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
      {initials}
    </div>
  )
}
