self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Просто пропускаем все запросы напрямую, чтобы всегда были свежие данные
  event.respondWith(fetch(event.request));
});

// Сообщения о критических остатках (приходят с сервера, даже когда программа закрыта)
self.addEventListener('push', (event) => {
  let j = {};
  try { j = event.data ? event.data.json() : {}; } catch (e) { j = {}; }
  const d = j.data || j.notification || {};
  const title = d.title || 'Склад';
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    vibrate: [200, 100, 200],
    tag: d.tag || 'crit-stock',
    renotify: true
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ('focus' in c) {
        c.postMessage({ type: 'goHome' });   // открытая программа переходит на главную
        return c.focus();
      }
    }
    return clients.openWindow('/');          // закрытая — открывается на главной
  }));
});
