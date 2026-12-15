/* NEGRET'S — service worker: cache-first dos assets, funciona sem internet, offline.html quando nada em cache */
const VER = 'negrets-v6.0.0';
const PRECACHE = [
  './', './app.html', './track.html', './lic-gate.js', './manifest.json', './offline.html',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon.png'
];
const CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => Promise.allSettled(PRECACHE.map(u => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    // bibliotecas e fontes externas: cache-first (ntfy.sh e /api sempre vão à rede)
    if (!CDN.includes(url.hostname)) return;
    e.respondWith(caches.open(VER).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r && r.ok) c.put(req, r.clone()); return r; } catch (err) { return hit || Response.error(); }
    }));
    return;
  }
  if (url.pathname.startsWith('/api/')) return; // backend nunca é cacheado
  e.respondWith(caches.open(VER).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
    if (req.mode === 'navigate') {
      return (await net) || hit || (await c.match('offline.html')) || Response.error();
    }
    return hit || (await net) || Response.error();
  }));
});
