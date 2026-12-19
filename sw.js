// Service worker OLYCITY R6 : coquille + données pré-cachées (hors ligne), puis
//  - pages HTML (navigations) et data/*.json : réseau d'abord, cache en secours (hors ligne) ;
//  - images, CSS, JS : « stale-while-revalidate » (cache immédiat, mise à jour en arrière-plan).
// Chemins relatifs : marche à la racine comme sous GitHub Pages (/olycity-r6/).
// VERSION = empreinte du contenu des fichiers pré-cachés, écrite par `npm run sw-version`
// (scripts/sw-version.mjs) ; `npm test` échoue si elle n'est pas à jour. Nouvelle VERSION :
// le nouveau service worker pré-cache les fichiers frais, supprime les anciens caches et prend
// la main ; la page ouverte se recharge alors une fois (js/pwa.mjs).
const VERSION = 'fb66d1a40902';
const PREFIXE = 'olycity-r6-';
const CACHE = PREFIXE + VERSION;

const COQUILLE = [
  './', 'index.html', 'agents.html', 'patch.html', 'match.html', 'map.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/site.css', 'css/maps.css', 'css/agents.css', 'css/patch.css', 'css/match.css',
  'js/maps-page.mjs', 'js/agents-page.mjs', 'js/patch-page.mjs', 'js/pwa.mjs',
  'js/render-map.mjs', 'js/render-agents.mjs', 'js/render-patch.mjs', 'js/nav-state.mjs',
  'js/data.mjs', 'js/html.mjs', 'js/badge.mjs', 'js/equipe.mjs', 'js/journal.mjs', 'js/match.mjs', 'js/match-page.mjs',
  'data/maps.json', 'data/operators.json', 'data/season.json', 'data/equipe.json', 'data/pieces.json', 'data/journal.json',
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

/** Pages et données : toujours la version du réseau quand il répond (revalidée, pas le cache HTTP). */
const reseauDabord = (url, page) => page || /\/data\/[^/]+\.json$/.test(url.pathname);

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
    const garder = res => {
      if (res.ok && (res.type === 'basic' || res.type === 'default')) cache.put(cle, res.clone());
      return res;
    };
    if (reseauDabord(url, page)) {
      // Navigation : requête simple sur l'URL (un Request « navigate » ne peut pas être recopié).
      // Une réponse redirigée ne peut pas servir une navigation : on la recopie sans le drapeau.
      const frais = page
        ? fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' })
          .then(r => (r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r))
        : fetch(req, { cache: 'no-cache' });
      const res = await frais.then(garder).catch(() => null);
      if (res) return res;
      const enCache = await cache.match(cle);
      if (enCache) return enCache;
      if (page) return (await cache.match('index.html')) ?? Response.error();
      return Response.error();
    }
    const enCache = await cache.match(cle);
    const reseau = fetch(req).then(garder).catch(() => null);
    if (enCache) { ev.waitUntil(reseau); return enCache; }
    const res = await reseau;
    return res ?? Response.error();
  })());
});
