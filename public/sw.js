// Service worker de Business Project : reçoit les notifications push même quand l'appli est fermée.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { title: 'Business Project', body: event.data ? event.data.text() : '' } }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Business Project', {
      body: data.body || '',
      tag: data.tag,
      icon: new URL('icon-192.png', self.registration.scope).href,
      data: { link: data.link || null },
    }).then(async () => {
      // appli fermée : le chiffre sur l'icône suit les notifications affichées (l'appli le corrige à l'ouverture)
      if (self.navigator.setAppBadge) await self.navigator.setAppBadge((await self.registration.getNotifications()).length).catch(() => {})
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = event.notification.data && event.notification.data.link
  const target = new URL(link ? '#' + link : '', self.registration.scope).href
  const id = event.notification.tag
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      for (const c of list) {
        if (id) c.postMessage({ type: 'notif-open', id }) // l'appli la marque comme lue
        if ('focus' in c) {
          await c.focus()
          if ('navigate' in c) { try { await c.navigate(target) } catch { /* ignoré */ } }
          return
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})

// Requis par certains navigateurs pour proposer « Installer l'appli ». Aucune mise en cache : l'appli exige internet.
self.addEventListener('fetch', () => {})
