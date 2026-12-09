import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import { renderAgents, topOperators } from '../js/render-agents.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const operators = await loadJson(dir + 'operators.json');
const season = await loadJson(dir + 'season.json');
const maps = await loadJson(dir + 'maps.json');

test('changements de saison : Doc, Thunderbird, MBZ-19, ACS12, TCSG12 avec source et période', () => {
  const html = renderAgents(operators, season, maps);
  assert.match(html, /E-Heal Monitor/);
  assert.match(html, /Kóna Station/);
  assert.match(html, /MBZ-19/);
  assert.match(html, /ACS12[^]*45[^]*69/);
  assert.match(html, /TCSG12[^]*50[^]*75/);
  assert.match(html, /Y11S4, page officielle du 1er décembre 2026/);
  assert.match(html, /href="https:\/\/www\.ubisoft\.com[^"]*vitalsignal"/);
});

test('bans officiels : barres attaque et défense avec période visible', () => {
  const html = renderAgents(operators, season, maps);
  assert.match(html, /Solid Snake[^]*58/);
  assert.match(html, /Mira[^]*89/);
  assert.match(html, /Y11S3\.1 · classé PC Platine\+/);
  assert.match(html, /role="meter"|<progress|class="ban-barre"/);
});

const ops = [
  { id: 'a1', nom: 'Alpha', camp: 'atk' }, { id: 'a2', nom: 'Bravo', camp: 'atk' },
  { id: 'd1', nom: 'Delta', camp: 'def' }, { id: 'd2', nom: 'Echo', camp: 'def' },
];
const c = (...ids) => ({ site: 's', agents: ids.map(id => ({ id, poste: 'p', alt: ['a2'] })) });
const fx = [
  { slug: 'm1', nom: 'Map Un', compos: { atk: [c('a1', 'a2'), c('a1')], def: [c('d1')] } },
  { slug: 'm2', nom: 'Map Deux', compos: { atk: [c('a1')], def: [c('d1', 'd2'), c('d2')] } },
];

test('agents conseillés : compte les compos (titulaires), pas les alternatives', () => {
  const top = topOperators(ops, fx, 'atk');
  assert.deepEqual(top.map(t => [t.id, t.count]), [['a1', 3], ['a2', 1]]);
  assert.deepEqual(top[0].maps.map(m => m.slug), ['m1', 'm2']);
  const topDef = topOperators(ops, fx, 'def');
  assert.deepEqual(topDef.map(t => [t.id, t.count]), [['d1', 2], ['d2', 2]]);
});

test('agents conseillés : limité à 8 par camp, libellé et liens vers les maps', () => {
  const html = renderAgents(operators, season, maps);
  assert.match(html, /Choix OLYCITY d'après nos compos|Choix OLYCITY d&#39;après nos compos/);
  assert.match(html, /href="map\.html\?m=bank"/);
  assert.ok(topOperators(operators, maps, 'atk').length <= 8);
});

test('échappement des données', () => {
  const evil = { ...season, changements: [{ id: 'doc', titre: '<img src=x onerror=1>', texte: '<script>x</script>' }] };
  const html = renderAgents([{ id: 'a1', nom: '<b>X</b>', camp: 'atk' }], evil, [{ slug: 'm"1', nom: '<i>M</i>', compos: { atk: [c('a1')], def: [] } }]);
  assert.doesNotMatch(html, /<script>|<img src=x|<b>X|<i>M/);
  assert.doesNotMatch(html, /href="map\.html\?m=m"1/);
});

test('badges partout où un agent est cité : changements, bans, conseillés', () => {
  const html = renderAgents(operators, season, maps);
  const changes = html.match(/<section class="bloc changes"[\s\S]*?<\/section>/)[0];
  assert.match(changes, /<img class="badge badge-change" src="assets\/agents\/doc\.webp" alt="Doc"/);
  assert.match(changes, /alt="Thunderbird"/);
  const bans = html.match(/<section class="bloc bans-top"[\s\S]*?<\/section>/)[0];
  for (const camp of ['atk', 'def']) for (const t of season.bans[camp].taux) assert.ok(bans.includes(`src="assets/agents/${t.id}.webp" alt="${t.nom}"`), t.id);
  const conseil = html.match(/<section class="bloc conseilles"[\s\S]*?<\/section>/)[0];
  assert.equal((conseil.match(/<li class="conseil">\s*<img class="badge"/g) ?? []).length, (conseil.match(/<li class="conseil">/g) ?? []).length);
});
