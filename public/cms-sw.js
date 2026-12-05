/*
 * Portfolio CMS service worker (scope /cms): makes the CMS installable and draws its phone
 * notifications. Pushes come from Firebase Cloud Messaging as data-only messages
 * ({ title, body, url, tag }), so every notification looks the same on every device.
 * No caching: the CMS always needs the live server, and stale owner pages would be worse than none.
 */
const ICON = '/legacy-brand/favicon-192x192.png';
const BADGE = '/legacy-brand/favicon-96x96.png';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** Only links into this site's CMS may be opened from a notification. */
function safeUrl(raw) {
  try {
    const u = new URL(raw, self.location.origin);
    if (u.origin === self.location.origin && u.pathname.startsWith('/cms')) return u.href;
  } catch {
    /* fall through */
  }
  return new URL('/cms', self.location.origin).href;
}

self.addEventListener('push', (event) => {
  let d = {};
  try {
    const j = event.data ? event.data.json() : {};
    d = j.data || j.notification || j;
  } catch {
    d = { title: 'Portfolio CMS', body: event.data ? event.data.text() : '' };
  }
  const title = String(d.title || 'Portfolio CMS').slice(0, 120);
  const tag = d.tag ? String(d.tag).slice(0, 80) : undefined;
  event.waitUntil(
    self.registration.showNotification(title, {
      body: String(d.body || '').slice(0, 240),
      icon: ICON,
      badge: BADGE,
      tag,
      renotify: Boolean(tag),
      timestamp: Date.now(),
      data: { url: safeUrl(d.url || '/cms') },
      actions: [{ action: 'open', title: 'Open' }],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || new URL('/cms', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of wins) {
        if (new URL(w.url).pathname.startsWith('/cms') && 'focus' in w) {
          await w.focus();
          if ('navigate' in w) await w.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
