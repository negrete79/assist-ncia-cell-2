/* NEGRET'S SISTEMAS — service worker: app instalável e funcional sem internet. */
const PRE = [
  './', './index.html', './acompanhamento.html', './offline.html', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon.png'
];
self.addEventListener('install', e => { e.waitUntil(caches.open('ns-v1').then(c => c.addAll(PRE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== 'ns-v1').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'api.qrserver.com') { // QR codes: rede com fallback em cache
    e.respondWith(caches.open('ns-v1').then(async c => { const m = await c.match(e.request); const f = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => m); return m || f; }));
    return;
  }
  if (url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open('ns-v1').then(cc => cc.put(e.request, c)); return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || caches.match('./offline.html')));
    return;
  }
  e.respondWith(caches.open('ns-v1').then(async c => { const m = await c.match(e.request, { ignoreSearch: true }); const f = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => m); return m || f; }));
});
