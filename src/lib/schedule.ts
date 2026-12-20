import { supabase } from './supabase'

// L'appli ne voit jamais le lien de l'emploi du temps (il contient un jeton privé) :
// tout passe par l'Edge Function « schedule ».
const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/schedule`

export type ScheduleEvent = { id: string; title: string; start: string; end: string | null; allDay: boolean; location: string; description: string }
export type ScheduleData = { configured: boolean; label?: string; events: ScheduleEvent[]; error?: string; fetched_at?: string }

async function headers(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  return {
    authorization: `Bearer ${data.session?.access_token ?? ''}`,
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    'content-type': 'application/json',
  }
}
async function failure(r: Response): Promise<Error> {
  let msg = `Erreur ${r.status}`
  try { msg = (await r.json()).error ?? msg } catch { /* réponse non JSON */ }
  return new Error(msg)
}

export async function getSchedule(): Promise<ScheduleData> {
  const r = await fetch(`${base}?action=events`, { headers: await headers() })
  if (!r.ok) throw await failure(r)
  return r.json()
}
export async function saveSchedule(workspaceId: string, url: string, label: string): Promise<{ count: number; label: string }> {
  const r = await fetch(`${base}?action=save`, { method: 'POST', headers: await headers(), body: JSON.stringify({ workspace_id: workspaceId, url, label }) })
  if (!r.ok) throw await failure(r)
  return r.json()
}
export async function removeSchedule(workspaceId: string): Promise<void> {
  const r = await fetch(`${base}?action=remove`, { method: 'POST', headers: await headers(), body: JSON.stringify({ workspace_id: workspaceId }) })
  if (!r.ok) throw await failure(r)
}

const TZ = 'Europe/Paris'
export const slotTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
export const slotDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ })
export const slotDayLabel = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })
