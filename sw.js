/* NEGRET'S — service worker mínimo (PWA instalável, sem alterar o app).
   Rede primeiro; cache só para o shell básico em caso de falha de rede. */
const SHELL = [
  './app.html',
  './track.html',
  './offline.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open('negrets-shell-v1').then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== 'negrets-shell-v1').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // APIs e ntfy passam direto

  // navegação: rede primeiro, cai para o cache e depois para a página offline
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((r) => r)
        .catch(() =>
          caches.match(e.request).then((m) => m || caches.match('./offline.html'))
        )
    );
    return;
  }

  // estáticos do shell: cache primeiro
  if (/\/(icon-192\.png|icon-512\.png|apple-touch-icon\.png|manifest\.json)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(e.request).then((m) => m || fetch(e.request).then((r) => {
        const cl = r.clone();
        caches.open('negrets-shell-v1').then((c) => c.put(e.request, cl));
        return r;
      }))
    );
  }
  // todo o resto: rede direta
});

/* ===== Notificações push (v1.9.8.10) — o aviso chega até com o app fechado ===== */
self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) {}
  const ic = new URL('./icon-192.png', self.registration.scope).href;
  e.waitUntil(
    self.registration.showNotification(p.title || "NEGRET'S", {
      body: p.body || 'Toque para abrir o app',
      icon: ic,
      badge: ic,
      data: { link: p.link || '' },
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '';
  e.waitUntil(
    (async () => {
      const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (link) {
        const hit = cs.find((c) => c.url === link);
        if (hit) return hit.focus();
        return self.clients.openWindow(link);
      }
      const app = cs.find((c) => (c.url || '').includes('app.html'));
      if (app) return app.focus();
      return self.clients.openWindow('./app.html');
    })()
  );
});
