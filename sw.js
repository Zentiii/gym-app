// Tryb offline: najpierw sieć (żeby zawsze była najnowsza wersja), a bez zasięgu — kopia z pamięci.
// Zapytania do Google (synchronizacja, fonty) idą zawsze prosto do sieci.
const CACHE = 'silka-v13';
// Duże pliki modelu 3D: zapisują się przy pierwszym otwarciu opisu z animacją i potem zawsze idą z pamięci telefonu.
// Podmieniasz cokolwiek z tych plików — podbij MODEL.
const MODEL = 'silka-model-v6';
const BIG = /\/model\/([a-z_]+\.(bin|webp)|three\.min\.js)$/;
const ASSETS = ['./', './index.html', './biblioteka.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
  ...Array.from({ length: 12 }, (_, i) => './instrukcja/' + String(i + 1).padStart(2, '0') + '.webp')];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== MODEL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const path = new URL(req.url).pathname;
  if (BIG.test(path)) {
    e.respondWith(caches.open(MODEL).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) await c.put(req, res.clone());
      return res;
    }));
    return;
  }
  e.respondWith(
    fetch(req)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then(r => r || (path.includes('/model/') ? Response.error() : caches.match('./index.html'))))
  );
});
