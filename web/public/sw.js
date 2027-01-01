// Shows what is pushed, and opens what it is about. It keeps nothing of the site: 2027 is about now.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  const note = event.data?.json() ?? { title: '2027', body: '', url: '/' }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      // Somebody who is looking at 2027 has already seen it there.
      if (windows.some((w) => w.focused)) return
      return self.registration.showNotification(note.title, { body: note.body, tag: note.tag, icon: '/icon-192.png', badge: '/badge.png', data: { url: note.url } })
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0]
      if (!open) return self.clients.openWindow(url)
      await open.focus()
      // The page goes there by itself, without loading again.
      open.postMessage({ go: url })
    }),
  )
})
