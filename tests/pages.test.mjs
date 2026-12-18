import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const page = f => readFileSync(new URL(f, root), 'utf8');

test('map.html redirige vers index.html en gardant ?m= (et le #)', () => {
  const html = page('map.html');
  const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const vers = [];
  const location = { search: '?m=villa', hash: '#x', replace: u => vers.push(u) };
  new Function('location', code)(location);
  assert.deepEqual(vers, ['index.html?m=villa#x']);
  assert.match(html, /<noscript><meta http-equiv="refresh" content="0; url=index.html"><\/noscript>/);
});

test('barre du haut : Maps / Agents / Patch Y11S4, page courante marquée, lien Strats ↗ (connexion Discord)', () => {
  for (const [f, cur] of [['index.html', 'index.html'], ['agents.html', 'agents.html'], ['patch.html', 'patch.html'], ['match.html', 'match.html']]) {
    const html = page(f);
    const nav = html.match(/<nav class="topnav" aria-label="Principal">[\s\S]*?<\/nav>/)[0];
    assert.match(nav, /href="index.html"[^>]*>Maps</, f);
    assert.match(nav, /href="agents.html"[^>]*>Agents</, f);
    assert.match(nav, /href="patch.html"[^>]*>Patch <span class="nav-saison">Y11S4<\/span>/, f);
    assert.match(nav, /href="match.html"[^>]*>Match</, f);
    assert.equal((nav.match(/aria-current="page"/g) ?? []).length, 1, f);
    assert.ok(nav.includes(`href="${cur}" aria-current="page"`), f);
    assert.match(html, /<a class="topbar-strats" href="https:\/\/strats\.olycity\.fr\/" target="_blank" rel="noopener noreferrer"[^>]*><span class="topbar-strats-l">Strats <span aria-hidden="true">↗<\/span><\/span><small>Connexion Discord<\/small><\/a>/, f);
    assert.match(html, /Visuels, badges et plans : Ubisoft/, f);
    assert.match(html, /<a class="evitement" href="#main">/, f);
    // Chemins relatifs (GitHub Pages) : aucun href/src absolu vers la racine.
    assert.doesNotMatch(html, /(?:href|src)="\/(?!\/)/, f);
    for (const [, css] of html.matchAll(/href="(css\/[^"]+)"/g)) assert.ok(existsSync(new URL(css, root)), css);
    for (const [, js] of html.matchAll(/src="(js\/[^"]+)"/g)) assert.ok(existsSync(new URL(js, root)), js);
  }
});

test('index.html est l’outil Maps (sélecteur + outil), sans grille d’accueil', () => {
  const html = page('index.html');
  assert.match(html, /id="picker-root"/);
  assert.match(html, /id="tool-root"/);
  assert.match(html, /src="js\/maps-page\.mjs"/);
  assert.doesNotMatch(html, /Choisis la map|map-grid/);
});

test('styles : raccourcis lisibles (12 px au moins), bombsites jamais tronqués sur mobile', () => {
  const css = page('css/maps.css');
  // Raccourcis : plus de légende (title du champ) ; les touches affichées restent lisibles (12 px au moins).
  assert.ok(Number(css.match(/^kbd \{[^}]*font: 600 ([\d.]+)rem/m)[1]) * 16 >= 12);
  assert.doesNotMatch(css.match(/\.site-tab \.site-nom \{[^}]*\}/g).join(''), /text-overflow: ellipsis|white-space: nowrap/);
});
