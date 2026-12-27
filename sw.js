// Tryb offline: najpierw sieć (żeby zawsze była najnowsza wersja), a bez zasięgu — kopia z pamięci.
// Zapytania do Google (synchronizacja, fonty) idą zawsze prosto do sieci.
const CACHE = 'silka-v16';
// Pliki modelu 3D: adres ma skrót zawartości (?h=…, spis w model/pliki.js), więc zapisany plik nigdy się nie starzeje i zawsze idzie z telefonu.
// Pobiera je ekran ładowania w index.html; stare wersje też usuwa on. Tej nazwy nie zmieniać: telefony musiałyby pobrać wszystko od nowa.
const MODEL = 'silka-model';
const BIG = /\/model\/([a-z_]+\.(bin|webp|json)|three\.min\.js)$/;
const ASSETS = ['./', './index.html', './biblioteka.js', './model/pliki.js', './model/model3d.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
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
    if (req.cache === 'reload') return; // ekran ładowania pobiera prosto z sieci, żeby widzieć postęp, i sam zapisuje
    e.respondWith(caches.open(MODEL).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && new URL(req.url).search) await c.put(req, res.clone());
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
