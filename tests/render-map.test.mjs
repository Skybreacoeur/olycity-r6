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
  // Une seule section Compos, une compo par camp et par bombsite, défense avant attaque.
  assert.equal((html.match(/<section class="bloc compos"/g) ?? []).length, 1);
  assert.equal((html.match(/<article class="compo" data-camp="atk"/g) ?? []).length, 1);
  assert.equal((html.match(/<article class="compo" data-camp="def"/g) ?? []).length, 1);
  assert.ok(html.indexOf('data-camp="def" data-site') < html.indexOf('data-camp="atk" data-site'));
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

test('renderCompo : 5 agents en badges (alt = nom, lazy), chacun avec « Si banni » et le badge du remplaçant', () => {
  const html = renderCompo(compoDef, 'def', operators);
  assert.equal((html.match(/<li class="agent"/g) ?? []).length, 5);
  compoDef.agents.forEach(a => {
    const n = nom(a.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(html, new RegExp(`<img class="badge badge-agent" src="assets/agents/${a.id}\\.webp" alt="${n}"[^>]*loading="lazy"`), a.id);
    const alt = nom(a.alt[0]);
    assert.ok(html.includes(`alt="${alt}"`), `badge du remplaçant ${alt}`);
    assert.ok(html.includes(`>${alt}</span>`), `nom visible du remplaçant ${alt}`);
  });
  assert.equal((html.match(/class="alt-label">Si banni</g) ?? []).length, 5);
  assert.match(html, /data-camp="def"/);
  assert.doesNotMatch(html, / hidden/);
  assert.match(renderCompo(compoDef, 'def', operators, undefined, { hidden: true }), /<article [^>]* hidden>/);
});

test('badge : repli sur l’initiale si l’icône manque, chemin d’icône non sûr refusé', async () => {
  const { badge } = await import('../js/badge.mjs');
  const ops = [{ id: 'x', nom: 'Xavier', icone: '' }, { id: 'y', nom: '<Y>', icone: 'javascript:alert(1)' }, { id: 'z', nom: 'Z', icone: 'assets/../secret.webp' }];
  assert.match(badge(ops, 'x'), /<span class="badge badge-vide" role="img" aria-label="Xavier">X<\/span>/);
  assert.doesNotMatch(badge(ops, 'y'), /<img|javascript/);
  assert.match(badge(ops, 'y'), /aria-label="&lt;Y&gt;"/);
  assert.doesNotMatch(badge(ops, 'z'), /<img/);
});

test('compos : onglets par bombsite (aria) + bascule Défense / Attaque, une seule compo visible', () => {
  const bank = real.find(m => m.slug === 'bank');
  const html = renderMap(bank, operators);
  const sec = html.match(/<section class="bloc compos"[\s\S]*?<\/section>/)[0];
  const tabs = sec.match(/<button type="button" role="tab"[^>]*>/g) ?? [];
  assert.equal(tabs.length, 3);
  tabs.forEach((t, i) => {
    assert.match(t, new RegExp(`aria-controls="site-panel-${i}"`));
    assert.match(t, new RegExp(`aria-selected="${i === 0}"`));
    assert.match(t, new RegExp(`tabindex="${i === 0 ? 0 : -1}"`));
  });
  assert.match(sec, /role="tablist" aria-label="Bombsite"/);
  assert.equal((sec.match(/role="tabpanel"/g) ?? []).length, 3);
  assert.match(sec, /<button type="button" class="camp-btn" data-camp="def" aria-pressed="true">Défense<\/button>/);
  assert.match(sec, /<button type="button" class="camp-btn" data-camp="atk" aria-pressed="false">Attaque<\/button>/);
  // 6 compos rendues, une seule visible : défense du premier bombsite, dans le seul panneau visible.
  const articles = sec.match(/<article class="compo"[^>]*>/g);
  assert.equal(articles.length, 6);
  const visibles = articles.filter(a => !/ hidden/.test(a));
  assert.deepEqual(visibles, ['<article class="compo" data-camp="def" data-site="0">']);
  const panels = sec.match(/<div class="site-panel"[^>]*>/g);
  assert.equal(panels.filter(p => !/ hidden/.test(p)).length, 1);
  assert.doesNotMatch(panels[0], / hidden/);
});

test('compos : bombsite sans compo pour un camp → message, pas d’onglet vide', () => {
  const html = renderMap({ ...full, compos: { def: [compoDef], atk: [] } }, operators);
  assert.doesNotMatch(html, /camp-bascule/);
  assert.equal((html.match(/role="tab"/g) ?? []).length, 1);
  const deux = renderMap({ ...full, compos: { def: [compoDef], atk: [{ ...compoAtk, site: 'Autre' }] } }, operators);
  assert.equal((deux.match(/role="tab"/g) ?? []).length, 2);
  assert.match(deux, /Pas de compo attaque pour ce bombsite/);
  assert.match(deux, /Pas de compo défense pour ce bombsite/);
});

test('en-tête : visuel de la map en grand (hero) avec nom et équilibre par-dessus', () => {
  const bank = real.find(m => m.slug === 'bank');
  const html = renderMap(bank, operators);
  const hero = html.match(/<header class="map-tete map-hero"[\s\S]*?<\/header>/)[0];
  assert.match(hero, /<img class="hero-img" src="assets\/maps\/bank\.webp" alt="Visuel officiel de Banque \(Ubisoft\)"[^>]*fetchpriority="high"/);
  assert.doesNotMatch(hero, /loading="lazy"/);
  assert.match(hero, /<h1>Banque<\/h1>/);
  assert.match(hero, /ATK 48/);
  assert.match(hero, /href="index\.html"/);
  assert.ok(html.indexOf('map-hero') < html.indexOf('class="bloc bans"'));
  const sans = renderMap({ ...full, visuel: 'javascript:alert(1)' }, operators);
  assert.match(sans, /map-hero sans-visuel/);
  assert.doesNotMatch(sans, /javascript/);
});

test('bans en grand : badge + nom de chaque agent banni, aucun banni dans les compos', () => {
  for (const m of real) {
    const html = renderMap(m, operators);
    for (const camp of ['atk', 'def']) for (const id of m.bans?.[camp] ?? []) {
      const bans = html.match(/<section class="bloc bans"[\s\S]*?<\/section>/)[0];
      assert.match(bans, new RegExp(`<img class="badge badge-ban" src="assets/agents/${id}\\.webp" alt="${nom(id)}"`), `${m.slug} ${id}`);
      const compos = html.match(/<section class="bloc compos"[\s\S]*?<\/section>/)?.[0] ?? '';
      assert.ok(!compos.includes(`assets/agents/${id}.webp`), `${m.slug} : banni ${id} présent dans une compo`);
    }
  }
});

test('notes : liste repliable', () => {
  const html = renderMap(full, operators);
  assert.match(html, /<details class="notes"><summary>[\s\S]*Notes[\s\S]*<\/summary>/);
  // Map sans compo ni ban : les notes sont la seule info, dépliées d'office.
  const kanal = renderMap(real.find(m => m.slug === 'kanal'), operators);
  assert.match(kanal, /<details class="notes" open>/);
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
  assert.match(html, /<h3 class="compo-site"><span class="compo-camp">Défense<\/span> <span class="compo-lieu"><span class="compo-etage">RDC<\/span> Coffre<\/span><\/h3>/);
  assert.match(html, /<span class="site-etage">RDC<\/span><span class="site-nom">Coffre<\/span>/);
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
