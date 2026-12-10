import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const lire = f => readFileSync(new URL(f, root), 'utf8');

test('manifeste : OLYCITY R6, noir, chemins relatifs (GitHub Pages /olycity-r6/), icônes présentes', () => {
  const m = JSON.parse(lire('manifest.webmanifest'));
  assert.equal(m.name, 'OLYCITY R6');
  assert.equal(m.scope, './');
  assert.equal(m.start_url, './index.html');
  assert.equal(m.display, 'standalone');
  assert.equal(m.theme_color, '#0b0c10');
  assert.equal(m.background_color, '#0b0c10');
  assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'));
  assert.ok(m.icons.some(i => i.purpose === 'maskable'));
  for (const i of m.icons) {
    assert.doesNotMatch(i.src, /^\//, i.src);
    assert.ok(statSync(new URL(i.src, root)).size > 0, i.src);
  }
});

test('service worker : cache versionné, pré-cache de fichiers existants (coquille + données), anciens caches supprimés', () => {
  const sw = lire('sw.js');
  assert.match(sw, /const VERSION = '[\w.-]+';/);
  assert.match(sw, /const CACHE = PREFIXE \+ VERSION;/);
  assert.match(sw, /k\.startsWith\(PREFIXE\) && k !== CACHE/);
  assert.match(sw, /skipWaiting\(\)/);
  assert.match(sw, /clients\.claim\(\)/);
  const liste = [...sw.match(/const COQUILLE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
  for (const f of liste) {
    assert.doesNotMatch(f, /^\/(?!\/)/, `chemin absolu : ${f}`);
    if (f !== './') assert.ok(existsSync(new URL(f, root)), `absent : ${f}`);
  }
  // Tout le JS, le CSS et les données du site sont pré-cachés (hors outils Node).
  const attendus = [
    ...readdirSync(new URL('js/', root)).filter(f => f.endsWith('.mjs') && f !== 'data-node.mjs').map(f => `js/${f}`),
    ...readdirSync(new URL('css/', root)).map(f => `css/${f}`),
    ...readdirSync(new URL('data/', root)).filter(f => f.endsWith('.json')).map(f => `data/${f}`),
    'index.html', 'agents.html', 'patch.html', 'manifest.webmanifest',
  ];
  for (const f of attendus) assert.ok(liste.includes(f), `pas pré-caché : ${f}`);
});

test('pages : manifeste, icône iOS, enregistrement du SW relatif, modulepreload vers des fichiers existants', () => {
  for (const f of ['index.html', 'agents.html', 'patch.html']) {
    const html = lire(f);
    assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/, f);
    assert.match(html, /<link rel="apple-touch-icon" href="assets\/icons\/icon-180\.png">/, f);
    assert.match(html, /<script type="module" src="js\/pwa\.mjs"><\/script>/, f);
    for (const [, js] of html.matchAll(/rel="modulepreload" href="([^"]+)"/g)) assert.ok(existsSync(new URL(js, root)), `${f} : ${js}`);
  }
  assert.match(lire('js/pwa.mjs'), /register\('sw\.js'\)/);
  const index = lire('index.html');
  for (const d of ['maps', 'operators', 'season']) assert.match(index, new RegExp(`<link rel="preload" href="data/${d}\.json" as="fetch" crossorigin>`));
});

test('index.html : recherche (/), barre camp / bombsite séparée, hero réservé avant le chargement', () => {
  const html = lire('index.html');
  assert.match(html, /<input class="recherche-champ" id="recherche" type="search"[^>]*aria-keyshortcuts="\/"/);
  assert.match(html, /<button type="button" class="recherche-btn" id="recherche-btn" aria-controls="recherche" aria-expanded="false"/);
  assert.match(html, /id="ctrl-root" class="ctrl-zone"/);
  assert.match(html, /<div id="tool-root" class="tool"><div class="map-hero squelette" aria-hidden="true"><\/div>/);
  assert.match(html, /class="raccourcis"/);
});

test('vignettes du sélecteur à la taille affichée : ~100 Ko au plus pour les 15', () => {
  const dir = new URL('assets/maps/vignettes/', root);
  const tailles = readdirSync(dir).map(f => statSync(new URL(f, dir)).size);
  assert.equal(tailles.length, 15);
  assert.ok(tailles.reduce((a, b) => a + b, 0) <= 100 * 1024, `${tailles.reduce((a, b) => a + b, 0)} octets`);
  assert.ok(Math.max(...tailles) <= 8 * 1024);
});
