// Edge Function « deliver » : envoie les e-mails (Resend) et les notifications push (Web Push)
// pour les notifications en attente. Appelée par la base (déclencheur + pg_cron), jamais par l'appli.
// E-mail : soit SMTP (ex. Gmail : SMTP_USER + SMTP_PASS = « mot de passe d'application »), soit Resend (RESEND_API_KEY).
// Secrets : EMAIL_FROM, APP_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.)
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import nodemailer from 'npm:nodemailer@6.9.16'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const APP_URL = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '')
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const SMTP_USER = Deno.env.get('SMTP_USER') ?? ''
const SMTP_PASS = Deno.env.get('SMTP_PASS') ?? ''
const smtp = SMTP_USER && SMTP_PASS
  ? nodemailer.createTransport({
      host: Deno.env.get('SMTP_HOST') ?? 'smtp.gmail.com',
      port: Number(Deno.env.get('SMTP_PORT') ?? 465),
      secure: Number(Deno.env.get('SMTP_PORT') ?? 465) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  : null
const FROM = Deno.env.get('EMAIL_FROM') || (SMTP_USER ? `Business Project <${SMTP_USER}>` : 'Business Project <onboarding@resend.dev>')
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@example.com', VAPID_PUBLIC, VAPID_PRIVATE)
}

type Notif = { id: string; user_id: string; type: string; title: string; body: string; link: string | null }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const openUrl = (n: Notif) => (n.link ? `${APP_URL}/#${n.link}` : APP_URL)

function emailHtml(n: Notif) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:520px;margin:0 auto;padding:24px">
    <div style="background:#fff;border-radius:12px;padding:24px">
      <p style="margin:0 0 4px;font-size:12px;color:#64748b">Business Project</p>
      <h1 style="margin:0 0 12px;font-size:18px">${esc(n.title)}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;white-space:pre-line">${esc(n.body)}</p>
      <a href="${esc(openUrl(n))}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px">Ouvrir dans l'appli</a>
    </div>
    <p style="font-size:11px;color:#94a3b8;text-align:center">Tu peux choisir les e-mails que tu reçois dans « Préférences de notifications ».</p>
  </div></body></html>`
}

// Heures calmes : les personnes dans leur plage « ne pas déranger » (heure de Paris) ne reçoivent ni e-mail ni push
// pendant ce temps ; leurs notifications restent en attente et partent à la fin de la plage (si < 24 h).
async function quietIds(): Promise<string[]> {
  const { data } = await supabase.rpc('quiet_user_ids')
  return (data as string[] | null) ?? []
}

async function sendEmails(): Promise<{ sent: number; failed: number; skipped?: string }> {
  if (!smtp && !RESEND_KEY) return { sent: 0, failed: 0, skipped: 'aucun service e-mail configuré (SMTP_USER/SMTP_PASS ou RESEND_API_KEY)' }
  // « réserver » les lignes d'un coup : deux appels simultanés n'envoient jamais deux fois le même e-mail
  const quiet = await quietIds()
  let q = supabase.from('notifications')
    .update({ email_sent_at: new Date().toISOString() })
    .eq('email', true).is('email_sent_at', null)
    .gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString())
  if (quiet.length) q = q.not('user_id', 'in', `(${quiet.join(',')})`)
  const { data: claimed, error } = await q.select('id,user_id,type,title,body,link')
  if (error) throw error
  let sent = 0, failed = 0
  for (const n of (claimed ?? []) as Notif[]) {
    const { data: prof } = await supabase.from('profiles').select('email').eq('id', n.user_id).maybeSingle()
    let ok = false
    if (prof?.email) {
      const text = `${n.title}\n\n${n.body}\n\n${openUrl(n)}`
      try {
        if (smtp) {
          await smtp.sendMail({ from: FROM, to: prof.email, subject: n.title, html: emailHtml(n), text })
          ok = true
        } else {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: FROM, to: [prof.email], subject: n.title, html: emailHtml(n), text }),
          })
          ok = res.ok
          if (!ok) console.error('Resend', res.status, await res.text())
        }
      } catch (e) {
        console.error('e-mail', (e as Error).message)
      }
    }
    if (ok) sent++
    else {
      failed++
      await supabase.from('notifications').update({ email_sent_at: null }).eq('id', n.id) // on réessaiera (24 h max)
    }
  }
  return { sent, failed }
}

async function sendPushes(): Promise<{ sent: number; failed: number; skipped?: string }> {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return { sent: 0, failed: 0, skipped: 'clés VAPID manquantes' }
  const quiet = await quietIds()
  let q = supabase.from('notifications')
    .update({ push_sent_at: new Date().toISOString() })
    .eq('push', true).is('push_sent_at', null)
    .gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString())
  if (quiet.length) q = q.not('user_id', 'in', `(${quiet.join(',')})`)
  const { data: claimed, error } = await q.select('id,user_id,type,title,body,link')
  if (error) throw error
  let sent = 0, failed = 0
  for (const n of (claimed ?? []) as Notif[]) {
    const { data: subs } = await supabase.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', n.user_id)
    let delivered = 0
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: n.title, body: n.body.slice(0, 180), link: n.link, tag: n.id }),
          { TTL: 24 * 3600 },
        )
        delivered++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) await supabase.from('push_subscriptions').delete().eq('id', s.id) // appareil désinscrit
        else console.error('push', code, (e as Error).message)
      }
    }
    if (delivered > 0 || !subs?.length) sent += delivered > 0 ? 1 : 0
    else {
      failed++
      await supabase.from('notifications').update({ push_sent_at: null }).eq('id', n.id)
    }
  }
  return { sent, failed }
}

Deno.serve(async (req) => {
  const given = req.headers.get('x-deliver-secret') ?? ''
  const { data: row } = await supabase.from('app_settings').select('value').eq('key', 'deliver_secret').maybeSingle()
  if (!row || given !== row.value) return new Response('forbidden', { status: 403 })
  try {
    const [email, push] = [await sendEmails(), await sendPushes()]
    return Response.json({ email, push })
  } catch (e) {
    console.error(e)
    return new Response(String((e as Error).message ?? e), { status: 500 })
  }
})
