import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { useProfile, useWorkspace } from '../../hooks/useData'
import ScheduleSection from './ScheduleSection'
import PasswordSection from './PasswordSection'
import { useAuth } from '../auth/AuthProvider'
import Avatar from '../../components/layout/Avatar'

const input =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800'

export default function ProfilePage() {
  const { session } = useAuth()
  const uid = session!.user.id
  const qc = useQueryClient()
  const { data: profile } = useProfile()
  const { data: ws } = useWorkspace()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (profile) {
      setFirstName(profile.first_name)
      setLastName(profile.last_name)
    }
  }, [profile])

  const refresh = () => qc.invalidateQueries({ queryKey: ['profile', uid] })

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const { error } = await supabase
      .from('profiles')
      .update({ first_name: firstName.trim(), last_name: lastName.trim() })
      .eq('id', uid)
    if (error) return setError(frenchError(error.message))
    setMessage('Profil enregistré ✓')
    refresh()
  }

  async function uploadAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    if (!file.type.startsWith('image/') || file.size > 3 * 1024 * 1024)
      return setError('Choisis une image de 3 Mo maximum.')
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg'
    const path = `${uid}/avatar-${Date.now()}.${ext}`
    const up = await supabase.storage.from('avatars').upload(path, file, { upsert: true })
    if (up.error) return setError(frenchError(up.error.message))
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const { error } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', uid)
    if (error) return setError(frenchError(error.message))
    setMessage('Photo mise à jour ✓')
    refresh()
  }

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold">Mon profil</h1>
      <div className="mt-6 flex items-center gap-4">
        <Avatar profile={profile} size={72} />
        <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800">
          Changer la photo
          <input type="file" accept="image/*" className="hidden" onChange={uploadAvatar} />
        </label>
      </div>
      <form onSubmit={save} className="mt-6 flex flex-col gap-3">
        <input className={input} placeholder="Prénom" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        <input className={input} placeholder="Nom" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
        <input className={input + ' opacity-60'} disabled value={profile?.email ?? ''} />
        <button className="w-fit rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">Enregistrer</button>
        {message && <p className="text-sm text-emerald-600">{message}</p>}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </form>
      {ws && <ScheduleSection workspaceId={ws.workspace.id} />}
      <PasswordSection />
    </div>
  )
}
