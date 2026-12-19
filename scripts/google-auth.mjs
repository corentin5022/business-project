// Obtient le « refresh token » Google Drive une seule fois.
// Usage : node scripts/google-auth.mjs <chemin du client_secret_*.json>
// Écrit supabase/secrets.google.env (ignoré par git). N'affiche JAMAIS les secrets.
import http from 'node:http'
import fs from 'node:fs'

const file = process.argv[2]
if (!file) { console.error('Donne le chemin du fichier JSON téléchargé depuis Google Cloud.'); process.exit(1) }
const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
const c = raw.installed ?? raw.web
if (!c?.client_id || !c?.client_secret) { console.error('Fichier JSON inattendu.'); process.exit(1) }

const PORT = 53682
const redirect = `http://127.0.0.1:${PORT}`
const scope = 'https://www.googleapis.com/auth/drive.file'
const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
  client_id: c.client_id, redirect_uri: redirect, response_type: 'code',
  scope, access_type: 'offline', prompt: 'consent',
})

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, redirect)
  const code = u.searchParams.get('code')
  if (!code) { res.end('En attente…'); return }
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: c.client_id, client_secret: c.client_secret, redirect_uri: redirect, grant_type: 'authorization_code' }),
    })
    const t = await r.json()
    if (!t.refresh_token) throw new Error(t.error_description || t.error || 'pas de refresh token')
    fs.writeFileSync('supabase/secrets.google.env',
      `GOOGLE_CLIENT_ID=${c.client_id}\nGOOGLE_CLIENT_SECRET=${c.client_secret}\nGOOGLE_REFRESH_TOKEN=${t.refresh_token}\n`)
    res.end('Connexion réussie. Tu peux fermer cet onglet et revenir à Claude.')
    console.log('OK : supabase/secrets.google.env écrit (valeurs non affichées).')
  } catch (e) {
    res.end('Erreur : ' + e.message); console.error('Erreur :', e.message)
  }
  setTimeout(() => process.exit(0), 300)
})
server.listen(PORT, '127.0.0.1', () => {
  console.log('Ouvre ce lien dans le navigateur connecté au Gmail du groupe :\n' + url)
})
