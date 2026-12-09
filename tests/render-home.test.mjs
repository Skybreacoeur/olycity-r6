import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import { renderSeason, renderMapGrid } from '../js/render-home.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const maps = await loadJson(dir + 'maps.json');
const season = await loadJson(dir + 'season.json');
const operators = await loadJson(dir + 'operators.json');

test('renderMapGrid : 15 cartes, chacune renvoie vers map.html?m=<slug>', () => {
  const html = renderMapGrid(maps);
  assert.equal((html.match(/<li class="map-card[ "]/g) ?? []).length, 15);
  maps.forEach(m => assert.ok(html.includes(`href="map.html?m=${m.slug}"`), m.slug));
});

test('renderMapGrid : badge « Pro » uniquement sur les 9 maps pros', () => {
  const html = renderMapGrid(maps);
  assert.equal((html.match(/class="badge-pro"/g) ?? []).length, 9);
  assert.equal(maps.filter(m => m.pro).length, 9);
  const cartes = html.split('<li class="map-card').slice(1);
  maps.forEach((m, i) => assert.equal(/badge-pro/.test(cartes[i]), m.pro, m.slug));
});

test('renderMapGrid : vignette lazy, pas d’image sans plan, Banque mentionne Alley Access', () => {
  const html = renderMapGrid([...maps, { slug: 'x', nom: 'Sans plan', pro: false, etages: [] }]);
  assert.match(html, /<img[^>]*loading="lazy"/);
  const sans = html.split('<li class="map-card').pop();
  assert.doesNotMatch(sans, /<img/);
  const banque = html.split('<li class="map-card').find(c => c.includes('map.html?m=bank"'));
  assert.match(banque, /Nouvelle entrée Alley Access/);
  assert.equal((html.match(/Alley Access/g) ?? []).length, 1);
});

test('renderMapGrid : le texte est échappé', () => {
  const html = renderMapGrid([{ slug: 'a', nom: '<img src=x onerror=1>', pro: false, etages: [] }]);
  assert.doesNotMatch(html, /<img src=x/);
});

test('renderSeason : titre, date, changements, bans avec période et source', () => {
  const html = renderSeason(season);
  assert.match(html, /Y11S4 · Operation Vital Signal/);
  assert.match(html, /1er décembre 2026/);
  ['Doc', 'MBZ-19', 'Thunderbird', 'Fusils à pompe', 'Banque', 'Classé'].forEach(t => assert.ok(html.includes(t), t));
  const bans = html.match(/<section class="bloc bans"[\s\S]*?<\/section>/)[0];
  assert.match(bans, /Y11S3\.1 · classé PC Platine\+|Y11S3\.1 · PC Platine\+/);
  assert.match(bans, /Solid Snake/);
  assert.match(bans, /Mira/);
  assert.match(bans, /58 ?%/);
  assert.ok(bans.includes(`href="${season.bans.atk.url}"`));
});

test('renderSeason : les chiffres de saison portent leur source liée et leur période', () => {
  const html = renderSeason(season);
  const bloc = html.match(/<section class="bloc saison"[\s\S]*?<\/section>/)[0];
  ['45 dégâts', '10 s', '750 coups/min'].forEach(t => assert.ok(bloc.includes(t), t));
  const prov = bloc.match(/<p class="bloc-prov saison-prov">[\s\S]*?<\/p>/)?.[0];
  assert.ok(prov, 'ligne de provenance sous les changements');
  assert.ok(prov.includes(`href="${season.url}"`), 'lien vers la page officielle');
  assert.match(prov, /Ubisoft, page officielle Operation Vital Signal/);
  assert.match(prov, /Y11S4, page officielle du 1er décembre 2026/);
  assert.ok(bloc.indexOf('class="changements"') < bloc.indexOf('saison-prov'), 'provenance après la liste');
});

test('renderMapGrid : visuel officiel de chaque map (vignette, lazy), nom FR dessus, Banque à la une', () => {
  const html = renderMapGrid(maps);
  const cartes = html.split('<li class="map-card').slice(1);
  maps.forEach((m, i) => {
    const c = cartes[i];
    const src = m.slug === 'bank' ? m.visuel : m.vignette;
    assert.match(c, new RegExp(`<img class="map-visuel" src="${src}" alt="" loading="lazy"`), m.slug);
    assert.ok(c.indexOf('map-visuel') < c.indexOf('map-nom'), `${m.slug} : image en tête`);
  });
  assert.equal((html.match(/map-card-une/g) ?? []).length, 1);
  assert.match(cartes[maps.findIndex(m => m.slug === 'bank')], /^ map-card-une"/);
});

test('renderSeason : bans officiels avec badges d’agents (alt = nom) et lien vers la page Agents', () => {
  const html = renderSeason(season, operators);
  const bans = html.match(/<section class="bloc bans"[\s\S]*?<\/section>/)[0];
  assert.match(bans, /<img class="badge" src="assets\/agents\/solidsnake\.webp" alt="Solid Snake"[^>]*loading="lazy"/);
  assert.match(bans, /<img class="badge" src="assets\/agents\/mira\.webp" alt="Mira"/);
  assert.match(bans, /href="agents\.html"/);
  // Sans liste d'agents : repli lisible (initiale), jamais d'erreur.
  assert.match(renderSeason(season), /badge-vide/);
});
