// Edge Function « schedule » : synchronise l'emploi du temps PERSONNEL (un lien par personne) d'un lien iCal (NetYpareo, Google Agenda…).
//   GET  ?action=events                  -> événements (tous les membres de l'espace)
//   POST ?action=save   {workspace_id, url, label?}  -> (admin) enregistre le lien après l'avoir testé
//   POST ?action=remove {workspace_id}               -> (admin) retire le lien
// Le lien (qui contient un jeton privé) reste côté serveur : l'appli ne le voit jamais.
import { createClient } from 'npm:@supabase/supabase-js@2'

const URL_ = Deno.env.get('SUPABASE_URL')!
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

const MAX_BYTES = 5 * 1024 * 1024
const TZ_DEFAULT = 'Europe/Paris'

// ---------- sécurité du lien ----------
function checkUrl(raw: string): URL {
  let u: URL
  try { u = new URL(raw.trim()) } catch { throw new Error('Ce lien n’est pas valide.') }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Le lien doit commencer par http:// ou https://.')
  if (u.username || u.password) throw new Error('Le lien ne doit pas contenir d’identifiants.')
  const h = u.hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^[\d.]+$/.test(h) || h.includes(':'))
    throw new Error('Ce lien n’est pas accepté (adresse interne).')
  return u
}

// ---------- lecture iCal ----------
function offsetMs(ts: number, tz: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ts / 1000) * 1000
}
function wallToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s)
  try {
    let t = guess - offsetMs(guess, tz)
    t = guess - offsetMs(t, tz)
    return t
  } catch { return guess } // fuseau inconnu : on suppose l'heure UTC
}
function parseDate(value: string, params: string): { iso: string; allDay: boolean } | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
  if (!m) return null
  const [, y, mo, d, hh, mi, ss, z] = m
  if (hh === undefined) return { iso: `${y}-${mo}-${d}`, allDay: true }
  if (z) return { iso: new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mi, +(ss ?? 0))).toISOString(), allDay: false }
  const tz = params.match(/TZID=([^;:]+)/i)?.[1]?.replace(/^"|"$/g, '') ?? TZ_DEFAULT
  return { iso: new Date(wallToUtc(+y, +mo, +d, +hh, +mi, +(ss ?? 0), tz)).toISOString(), allDay: false }
}
const unescapeText = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')

export type Ev = { id: string; title: string; start: string; end: string | null; allDay: boolean; location: string; description: string }

function parseIcs(text: string): { label: string; events: Ev[] } {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('Ce lien ne renvoie pas un calendrier iCal.')
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')
  let label = ''
  const events: Ev[] = []
  let cur: Record<string, { v: string; p: string }> | null = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue }
    if (line === 'END:VEVENT') {
      if (cur?.DTSTART) {
        const s = parseDate(cur.DTSTART.v, cur.DTSTART.p)
        const e = cur.DTEND ? parseDate(cur.DTEND.v, cur.DTEND.p) : null
        if (s) events.push({
          id: unescapeText(cur.UID?.v ?? `${cur.DTSTART.v}-${cur.SUMMARY?.v ?? ''}`),
          title: unescapeText(cur.SUMMARY?.v ?? 'Sans titre'),
          start: s.iso, end: e?.iso ?? null, allDay: s.allDay,
          location: unescapeText(cur.LOCATION?.v ?? ''),
          description: unescapeText(cur.DESCRIPTION?.v ?? '').slice(0, 400),
        })
      }
      cur = null; continue
    }
    const i = line.indexOf(':')
    if (i < 0) continue
    const head = line.slice(0, i), value = line.slice(i + 1)
    const semi = head.indexOf(';')
    const name = (semi < 0 ? head : head.slice(0, semi)).toUpperCase()
    const params = semi < 0 ? '' : head.slice(semi + 1)
    if (cur) cur[name] = { v: value, p: params }
    else if (name === 'X-WR-CALNAME') label = unescapeText(value)
  }
  return { label, events }
}

// ---------- récupération (cache 10 min) ----------
const cache = new Map<string, { at: number; data: { label: string; events: Ev[] } }>()
async function load(url: string, force = false) {
  const c = cache.get(url)
  if (!force && c && Date.now() - c.at < 10 * 60_000) return c
  const u = checkUrl(url)
  const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { accept: 'text/calendar, text/plain, */*' } })
  if (!r.ok) throw new Error(`Le serveur de l’emploi du temps a répondu ${r.status}.`)
  const len = Number(r.headers.get('content-length') ?? 0)
  if (len > MAX_BYTES) throw new Error('Le calendrier est trop volumineux.')
  const buf = await r.arrayBuffer()
  if (buf.byteLength > MAX_BYTES) throw new Error('Le calendrier est trop volumineux.')
  const data = parseIcs(new TextDecoder('utf-8').decode(buf))
  const entry = { at: Date.now(), data }
  cache.set(url, entry)
  return entry
}

// Garde une fenêtre utile : rien avant le 4 janvier 2027 (début du Business Project), puis jusqu'à 1 an en avant.
const START = Date.parse('2027-01-04T00:00:00+01:00')
function windowed(events: Ev[]): Ev[] {
  const from = Math.max(START, Date.now() - 60 * 86400_000), to = Math.max(START, Date.now()) + 400 * 86400_000
  return events.filter((e) => { const t = Date.parse(e.start); return t >= from && t <= to }).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 2000)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const auth = req.headers.get('authorization') ?? ''
    const me = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } })
    const { data: u } = await me.auth.getUser(auth.replace(/^Bearer /i, ''))
    if (!u?.user) return json({ error: 'Connexion requise.' }, 401)
    const uid = u.user.id
    const action = new URL(req.url).searchParams.get('action') ?? 'events'

    if (req.method === 'GET' && action === 'events') {
      const { data: m } = await me.from('workspace_members').select('workspace_id').eq('user_id', uid).limit(1).maybeSingle()
      if (!m) return json({ configured: false, events: [] })
      const { data: feed } = await admin.from('schedule_feeds').select('url,label,updated_at').eq('workspace_id', m.workspace_id).eq('user_id', uid).maybeSingle()
      if (!feed) return json({ configured: false, events: [] })
      try {
        const { at, data } = await load(feed.url)
        return json({ configured: true, label: feed.label || data.label || 'Emploi du temps', events: windowed(data.events), fetched_at: new Date(at).toISOString() })
      } catch (e) {
        return json({ configured: true, label: feed.label, events: [], error: (e as Error).message })
      }
    }

    if (req.method === 'POST' && (action === 'save' || action === 'remove')) {
      const body = await req.json().catch(() => ({}))
      const wid: string = body.workspace_id ?? ''
      const { data: m } = await me.from('workspace_members').select('role').eq('workspace_id', wid).eq('user_id', uid).maybeSingle()
      if (!m) return json({ error: 'Tu ne fais pas partie de cet espace.' }, 403)
      if (action === 'remove') {
        await admin.from('schedule_feeds').delete().eq('workspace_id', wid).eq('user_id', uid)
        return json({ ok: true })
      }
      const url = String(body.url ?? '').trim()
      const { at, data } = await load(url, true) // teste le lien avant de l'enregistrer
      void at
      const label = String(body.label ?? '').trim().slice(0, 60) || data.label || 'Emploi du temps'
      const { error } = await admin.from('schedule_feeds').upsert({ workspace_id: wid, user_id: uid, url, label, updated_by: uid, updated_at: new Date().toISOString() }, { onConflict: 'workspace_id,user_id' })
      if (error) return json({ error: 'Enregistrement impossible.' }, 500)
      return json({ ok: true, label, count: windowed(data.events).length })
    }
    return json({ error: 'Action inconnue.' }, 400)
  } catch (e) {
    return json({ error: (e as Error).message }, 400)
  }
})
