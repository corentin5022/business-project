// Edge Function « reset-password » : mot de passe oublié par code à 8 chiffres envoyé par e-mail.
//   POST { action: 'request', email }                    -> envoie un code (réponse identique que le compte existe ou non)
//   POST { action: 'confirm', email, code, password }    -> vérifie le code et change le mot de passe
// Sécurité : code à usage unique, valable 15 min, 5 essais max, 1 demande / minute / compte, stocké haché (HMAC).
// Utilise les mêmes secrets e-mail que « deliver » (SMTP_USER/SMTP_PASS ou RESEND_API_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.16'

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY, { auth: { persistSession: false } })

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

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

async function hash(userId: string, code: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${userId}:${code}`))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 100_000_000).padStart(8, '0')

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
function html(code: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:520px;margin:0 auto;padding:24px"><div style="background:#fff;border-radius:12px;padding:24px">
    <p style="margin:0 0 4px;font-size:12px;color:#64748b">Business Project</p>
    <h1 style="margin:0 0 12px;font-size:18px">Ton code pour changer de mot de passe</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.5">Saisis ce code dans l'appli. Il est valable 15 minutes et ne fonctionne qu'une fois.</p>
    <p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:6px;font-family:monospace">${esc(code)}</p>
    <p style="margin:0;font-size:12px;color:#64748b">Tu n'as rien demandé ? Ignore cet e-mail : ton mot de passe actuel reste valable.</p>
  </div></div></body></html>`
}

async function sendMail(to: string, code: string) {
  const subject = 'Ton code Business Project'
  const text = `Ton code pour changer de mot de passe : ${code}\nIl est valable 15 minutes. Tu n'as rien demandé ? Ignore ce message.`
  if (smtp) { await smtp.sendMail({ from: FROM, to, subject, html: html(code), text }); return }
  if (!RESEND_KEY) throw new Error('aucun service e-mail configuré')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, html: html(code), text }),
  })
  if (!res.ok) throw new Error(`Resend ${res.status}`)
}

const BAD = 'Code invalide ou expiré. Redemande un code.'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)
  let b: { action?: string; email?: string; code?: string; password?: string }
  try { b = await req.json() } catch { return json({ error: 'Requête invalide.' }, 400) }
  const email = String(b.email ?? '').trim().toLowerCase()
  if (!email || email.length > 254 || !email.includes('@')) return json({ error: "L'adresse email n'est pas valide." }, 400)

  const { data: prof, error: profErr } = await admin.from('profiles').select('id').eq('email', email).maybeSingle()
  if (profErr) console.error('profil', profErr.message)

  if (b.action === 'request') {
    if (prof) {
      const { data: last } = await admin.from('password_resets').select('created_at').eq('user_id', prof.id).maybeSingle()
      if (!last || Date.now() - new Date(last.created_at).getTime() > 60_000) {
        const code = newCode()
        const { error: upErr } = await admin.from('password_resets').upsert({
          user_id: prof.id, code_hash: await hash(prof.id, code), attempts: 0,
          expires_at: new Date(Date.now() + 15 * 60_000).toISOString(), created_at: new Date().toISOString(),
        })
        if (upErr) { console.error('upsert', upErr.message); return json({ ok: true }) }
        try { await sendMail(email, code) } catch (e) { console.error('e-mail', (e as Error).message) }
      }
    }
    return json({ ok: true }) // même réponse que le compte existe ou non
  }

  if (b.action === 'confirm') {
    const code = String(b.code ?? '').replace(/\s/g, '')
    const password = String(b.password ?? '')
    if (password.length < 6) return json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' }, 400)
    if (!/^\d{8}$/.test(code) || !prof) return json({ error: BAD }, 400)
    const { data: row } = await admin.from('password_resets').select('*').eq('user_id', prof.id).maybeSingle()
    if (!row || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= 5) return json({ error: BAD }, 400)
    await admin.from('password_resets').update({ attempts: row.attempts + 1 }).eq('user_id', prof.id)
    if (row.code_hash !== await hash(prof.id, code)) return json({ error: BAD }, 400)
    const { error } = await admin.auth.admin.updateUserById(prof.id, { password })
    if (error) return json({ error: error.message }, 400)
    await admin.from('password_resets').delete().eq('user_id', prof.id)
    return json({ ok: true })
  }
  return json({ error: 'Action inconnue.' }, 400)
})
