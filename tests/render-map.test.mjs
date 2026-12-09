import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import { renderMap, renderCompo } from '../js/render-map.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const operators = await loadJson(dir + 'operators.json');
const real = await loadJson(dir + 'maps.json');
const ids = camp => operators.filter(o => o.camp === camp).map(o => o.id);
const [d1, d2, d3, d4, d5, d6, d7, d8, d9, d10, d11] = ids('def');
const [a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11] = ids('atk');
const nom = id => operators.find(o => o.id === id).nom;

const compoDef = { site: 'Coffre', origine: 'OLYCITY', agents: [d1, d2, d3, d4, d5].map((id, i) => ({ id, poste: `Poste ${i + 1}`, alt: [[d6, d7, d8, d9, d10][i]] })) };
const compoAtk = { site: 'Coffre', origine: 'OLYCITY', agents: [a1, a2, a3, a4, a5].map((id, i) => ({ id, poste: `Entrée ${i + 1}`, alt: [[a6, a7, a8, a9, a10][i]] })) };
const full = {
  slug: 'bank', nom: 'Banque', nomEn: 'Bank', pro: true,
  etages: [{ id: 'rdc', label: 'RDC', image: 'assets/plans/bank-rdc.webp' }],
  equilibre: { atk: 48, def: 52, source: 'Ubisoft Stats', periode: 'Y11S3 · Platine+', url: 'https://example.com/stats' },
  sites: [{ etage: 'rdc', nom: 'Coffre' }],
  bans: { atk: [a11], def: [d11], source: 'Ubisoft', periode: 'Y11S3', url: 'https://example.com/bans' },
  compos: { def: [compoDef], atk: [compoAtk] },
  notes: [{ texte: 'Tenir <b>le hall</b>', origine: 'OLYCITY' }],
  strats: 'https://strats.olycity.fr/#bank',
};

test('renderMap : nom FR, équilibre sourcé, lien strats, une section par camp', () => {
  const html = renderMap(full, operators);
  assert.match(html, /Banque/);
  assert.match(html, /ATK 48/);
  assert.match(html, /DEF 52/);
  assert.match(html, /<a href="https:\/\/example\.com\/stats"[^>]*>Ubisoft Stats<\/a>/);
  assert.match(html, /strats\.olycity\.fr\/#bank/);
  assert.match(html, /Strats du groupe sur strats\.olycity\.fr/);
  assert.equal((html.match(/<section[^>]*data-camp="atk"/g) ?? []).length, 1);
  assert.equal((html.match(/<section[^>]*data-camp="def"/g) ?? []).length, 1);
  assert.ok(html.indexOf('Compos défense') < html.indexOf('Compos attaque'));
  assert.match(html, /Choix OLYCITY/);
  assert.doesNotMatch(html, /Données à venir/);
});

test('renderMap : le texte est échappé', () => {
  const html = renderMap(full, operators);
  assert.match(html, /&lt;b&gt;le hall&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>le hall/);
  const evil = renderMap({ ...full, nom: '<img src=x onerror=alert(1)>' }, operators);
  assert.doesNotMatch(evil, /<img src=x/);
});

test('renderCompo : 5 agents, chacun avec « si banni : <alt> »', () => {
  const html = renderCompo(compoDef, 'def', operators);
  assert.equal((html.match(/<li class="agent"/g) ?? []).length, 5);
  compoDef.agents.forEach(a => {
    assert.ok(html.includes(nom(a.id)));
    assert.ok(html.includes(`si banni : ${nom(a.alt[0])}`));
  });
  assert.match(html, /data-camp="def"/);
  assert.doesNotMatch(html, /<img/);
});

test('map sans données : « Données à venir pour cette map », aucune section vide', () => {
  const empty = {
    ...real.find(m => m.slug === 'bank'),
    equilibre: null, sites: [], bans: { atk: [], def: [] }, compos: { def: [], atk: [] }, notes: [],
  };
  const html = renderMap(empty, operators);
  assert.match(html, /Données à venir pour cette map/);
  assert.doesNotMatch(html, /<section/);
  assert.doesNotMatch(html, /data-camp/);
});

test('chiffre d’une période antérieure : l’étiquette est dans le même bloc', () => {
  const html = renderMap(full, operators);
  const bloc = html.match(/<div class="equilibre"[\s\S]*?<\/div>/)[0];
  assert.match(bloc, /Y11S3 · Platine\+/);
  const bans = html.match(/<section class="bloc bans"[\s\S]*?<\/section>/)[0];
  assert.match(bans, /Y11S3/);
});

test('strats null : pas de lien', () => {
  assert.doesNotMatch(renderMap({ ...full, strats: null }, operators), /strats\.olycity\.fr/);
});

test('compos : l’étage du bombsite est affiché, titre de compo en h3', () => {
  const html = renderMap(full, operators);
  assert.match(html, /<h3 class="compo-site"><span class="compo-etage">RDC<\/span> Coffre<\/h3>/);
  assert.doesNotMatch(html, /<h4/);
  const seul = renderCompo(compoDef, 'def', operators);
  assert.doesNotMatch(seul, /compo-etage/);
});

test('legendeEtage : bombsites de l’étage, « pas à cet étage », ou map sans bombsites renseignés', async () => {
  const { legendeEtage } = await import('../js/render-map.mjs');
  const rdc = { id: 'rdc', label: 'RDC' };
  const un = { id: '1', label: '1er étage' };
  assert.match(legendeEtage(full, rdc), /Bombsite : Coffre/);
  assert.match(legendeEtage(full, un), /Pas de bombsite à cet étage/);
  const sans = { ...full, sites: [] };
  for (const e of [rdc, un]) {
    const html = legendeEtage(sans, e);
    assert.match(html, /Bombsites non renseignés pour cette map/);
    assert.doesNotMatch(html, /Pas de bombsite à cet étage/);
  }
  for (const slug of ['kanal', 'outback', 'calypso-casino']) {
    const m = real.find(x => x.slug === slug);
    for (const e of m.etages) assert.match(legendeEtage(m, e), /Bombsites non renseignés pour cette map/, `${slug} ${e.id}`);
  }
  assert.doesNotMatch(legendeEtage({ sites: [{ etage: 'rdc', nom: '<b>x</b>' }] }, { id: 'rdc', label: '<i>' }), /<b>|<i>/);
  const fort = real.find(x => x.slug === 'fortress');
  assert.match(legendeEtage(fort, { id: '1', label: '1er' }), /Commandant \/ Hammam · Dortoir \/ Briefing/);
  assert.doesNotMatch(legendeEtage(fort, { id: 'rdc', label: 'RDC' }), /Dortoir/);
});

test('renderMap : le bloc Bans rappelle qu’un ban vaut pour les deux équipes', () => {
  const bans = renderMap(full, operators).match(/<section class="bloc bans"[\s\S]*?<\/section>/)[0];
  assert.match(bans, /retire l'agent aux deux équipes/);
});
