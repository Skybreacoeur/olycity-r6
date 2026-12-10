// Service worker OLYCITY R6 : coquille + données pré-cachées, puis « stale-while-revalidate »
// (réponse immédiate depuis le cache, mise à jour du cache en arrière-plan).
// Chemins relatifs : marche à la racine comme sous GitHub Pages (/olycity-r6/).
// À chaque déploiement, changer VERSION : le nouveau service worker pré-cache les fichiers frais,
// supprime les anciens caches et prend la main ; la page ouverte se recharge alors une fois
// (js/pwa.mjs). Sans changement de VERSION, une modification apparaît au 2e rechargement.
const VERSION = '2026-12-10.1';
const PREFIXE = 'olycity-r6-';
const CACHE = PREFIXE + VERSION;

const COQUILLE = [
  './', 'index.html', 'agents.html', 'patch.html', 'map.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/site.css', 'css/maps.css', 'css/agents.css', 'css/patch.css',
  'js/maps-page.mjs', 'js/agents-page.mjs', 'js/patch-page.mjs', 'js/pwa.mjs',
  'js/render-map.mjs', 'js/render-agents.mjs', 'js/render-patch.mjs', 'js/nav-state.mjs',
  'js/data.mjs', 'js/html.mjs', 'js/badge.mjs',
  'data/maps.json', 'data/operators.json', 'data/season.json',
  'assets/icons/icon-192.png', 'assets/icons/icon-180.png',
];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(COQUILLE.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k.startsWith(PREFIXE) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || req.headers.has('range')) return;
  const page = req.mode === 'navigate';
  // Une seule entrée par page : index.html?m=bank&c=atk… est servi depuis index.html.
  const cle = page ? url.origin + url.pathname : req;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const enCache = await cache.match(cle);
    const reseau = fetch(req).then(res => {
      if (res.ok && res.type === 'basic') cache.put(cle, res.clone());
      return res;
    }).catch(() => null);
    if (enCache) { ev.waitUntil(reseau); return enCache; }
    const res = await reseau;
    if (res) return res;
    if (page) return (await cache.match('index.html')) ?? Response.error();
    return Response.error();
  })());
});
