// Pozwala otworzyć aplikację bez internetu. Pliki aplikacji: najpierw sieć, potem kopia,
// dzięki czemu nowa wersja pojawia się sama. Plakaty: najpierw kopia.
// Pod tym samym adresem działają też inne aplikacje, więc usuwamy tylko własne stare pamięci („aplikacja-…” i „plakaty-…”).
const APLIKACJA = 'aplikacja-v1', PLAKATY = 'plakaty-v1', LIMIT = 800;
const PLIKI = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/ikona-192.png',
  ...['app', 'views', 'html', 'store', 'tmdb', 'logic', 'importer', 'backup', 'config', 'sekcje', 'tagi'].map(n => `js/${n}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(APLIKACJA).then(c => c.addAll(PLIKI)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => /^(aplikacja|plakaty)-/.test(n) && ![APLIKACJA, PLAKATY].includes(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())));

async function zSieci(req) {
  const c = await caches.open(APLIKACJA);
  const zapas = () => c.match(req, { ignoreSearch: true });
  const siec = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
  siec.catch(() => {});
  const limit = new Promise(ok => setTimeout(async () => ok(await zapas()), 3000));
  try { return (await Promise.race([siec, limit])) ?? await siec; }
  catch { return (await zapas()) ?? Response.error(); }
}

async function zKopii(req) {
  const c = await caches.open(PLAKATY);
  const jest = await c.match(req);
  if (jest) return jest;
  const r = await fetch(req);
  if (r.ok && r.type !== 'opaque') {
    await c.put(req, r.clone());
    const k = await c.keys();
    if (k.length > LIMIT) await Promise.all(k.slice(0, k.length - LIMIT + 50).map(x => c.delete(x)));
  }
  return r;
}

self.addEventListener('fetch', e => {
  const { request: req } = e, u = new URL(req.url);
  if (req.method !== 'GET') return;
  if (u.hostname === 'image.tmdb.org') e.respondWith(zKopii(req));
  else if (u.origin === location.origin && !u.pathname.includes('/mock/')) e.respondWith(zSieci(req));
});
