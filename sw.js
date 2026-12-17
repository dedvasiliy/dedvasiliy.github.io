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
  const body = d.body || '';
  const save = caches.open('notif-log').then(async (c) => {
    let arr = [];
    try { const r = await c.match('/__notiflog'); if (r) arr = await r.json(); } catch (e) {}
    arr.unshift({ t: Date.now(), title: title, body: d.full || body });
    arr = arr.slice(0, 20);
    await c.put('/__notiflog', new Response(JSON.stringify(arr)));
  }).catch(() => {});
  event.waitUntil(Promise.all([save, self.registration.showNotification(title, {
    body: body,
    vibrate: [400, 150, 400, 150, 400],
    requireInteraction: true,
    tag: d.tag || 'crit-stock',
    renotify: true
  })]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ('focus' in c) {
        c.postMessage({ type: 'goHome' });   // открытая программа: главная + окно с текстом оповещений
        return c.focus();
      }
    }
    return clients.openWindow('/?n=1');      // закрытая: после входа покажет текст оповещений
  }));
});
