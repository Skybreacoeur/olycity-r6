import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import { renderAgents, topOperators, agentRows, trierLignes } from '../js/render-agents.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const operators = await loadJson(dir + 'operators.json');
const season = await loadJson(dir + 'season.json');
const maps = await loadJson(dir + 'maps.json');
const lignes = html => html.match(/<tr data-camp="[^"]+">[\s\S]*?<\/tr>/g) ?? [];
const nomLigne = tr => tr.match(/<span class="agent-nom">([^<]*)<\/span>/)[1];

test('tableau : taux de ban officiels en barres (badge alt = nom), période et source visibles', () => {
  const html = renderAgents(operators, season, maps);
  for (const camp of ['atk', 'def']) for (const t of season.bans[camp].taux) {
    assert.ok(html.includes(`src="assets/agents/${t.id}.webp" alt="${t.nom}"`), t.id);
  }
  assert.match(html, /Solid Snake[\s\S]*?53 %/);
  assert.match(html, /Mira[\s\S]*?87 %/);
  assert.match(html, /class="ban-barre" style="width:87%"/);
  assert.match(html, /Y11S3\.3 · classé PC Platine\+/);
  assert.doesNotMatch(html, /Y11S3\.1|designers-notes-y11s3-midseason/, 'plus aucun taux Y11S3.1');
  assert.match(html, /href="https:\/\/www\.ubisoft\.com[^"]*designers-notes[^"]*"/);
  assert.match(html, /<table class="outil-table">[\s\S]*<caption class="sr-only">/);
});

test('tri par défaut : ban % décroissant (aria-sort), agents sans taux en fin', () => {
  const html = renderAgents(operators, season, maps);
  assert.match(html, /<th scope="col" class="col-ban" aria-sort="descending"><button type="button" class="tri" data-tri="ban">/);
  const noms = lignes(html).map(nomLigne);
  assert.deepEqual(noms.slice(0, 3), ['Mira', 'Solid Snake', 'Kaid']);
  const sansTaux = lignes(html).findIndex(tr => tr.includes('Hors top 10'));
  assert.ok(sansTaux > 0 && lignes(html).slice(sansTaux).every(tr => tr.includes('Hors top 10')));
});

test('tri par compos et par nom, filtre de camp (aria-pressed)', () => {
  const parCompos = renderAgents(operators, season, maps, { tri: 'compos' });
  const counts = lignes(parCompos).map(tr => Number(tr.match(/<td class="col-compos num">(\d+)|<span class="vide">0/)[1] ?? 0));
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  assert.match(parCompos, /class="col-compos" aria-sort="descending"/);
  const parNom = lignes(renderAgents(operators, season, maps, { tri: 'nom' })).map(nomLigne);
  assert.deepEqual(parNom, [...parNom].sort((a, b) => a.localeCompare(b, 'fr')));
  const def = renderAgents(operators, season, maps, { camp: 'def' });
  assert.ok(lignes(def).every(tr => tr.startsWith('<tr data-camp="def"')));
  assert.match(def, /<button type="button" class="filtre" data-camp="def" aria-pressed="true">Défense<\/button>/);
  assert.match(renderAgents(operators, season, maps, { camp: 'x', tri: 'y' }), /data-camp="tous" aria-pressed="true"[\s\S]*aria-sort="descending"><button type="button" class="tri" data-tri="ban"/);
});

test('compos OLYCITY : compte des compos (titulaires), maps liées vers l’outil, bans OLYCITY signalés', () => {
  const rows = agentRows(operators, season, maps);
  const wamai = rows.find(r => r.id === 'wamai');
  assert.equal(wamai.compos, topOperators(operators, maps, 'def', Infinity).find(t => t.id === 'wamai').count);
  const html = renderAgents(operators, season, maps);
  assert.match(html, /href="index\.html\?m=bank"/);
  assert.doesNotMatch(html, /map\.html/);
  assert.match(html, /<strong>Compos<\/strong> : nos compos où l(?:'|&#39;)agent est titulaire\. <span class="tag-olycity">Choix OLYCITY<\/span>/);
  const azami = lignes(html).find(tr => nomLigne(tr) === 'Azami');
  assert.match(azami, /banni sur \d+ maps?/);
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

test('topOperators : compte les compos (titulaires), pas les alternatives', () => {
  const top = topOperators(ops, fx, 'atk');
  assert.deepEqual(top.map(t => [t.id, t.count]), [['a1', 3], ['a2', 1]]);
  assert.deepEqual(top[0].maps.map(m => m.slug), ['m1', 'm2']);
  assert.deepEqual(topOperators(ops, fx, 'def').map(t => [t.id, t.count]), [['d1', 2], ['d2', 2]]);
  assert.ok(topOperators(operators, maps, 'atk').length <= 8);
});

test('trierLignes : égalités départagées, tri inconnu sans erreur', () => {
  const rows = [{ nom: 'B', ban: null, compos: 2 }, { nom: 'A', ban: 5, compos: 0 }, { nom: 'C', ban: 5, compos: 1 }];
  assert.deepEqual(trierLignes(rows, 'ban').map(r => r.nom), ['C', 'A', 'B']);
  assert.equal(trierLignes(rows, '??').length, 3);
});

test('échappement des données', () => {
  const evil = { ...season, bans: { atk: { ...season.bans.atk, taux: [{ id: 'a1', nom: '<b>X</b>', pct: 3 }] }, def: season.bans.def } };
  const html = renderAgents([{ id: 'a1', nom: '<b>X</b>', camp: 'atk' }], evil, [{ slug: 'm"1', nom: '<i>M</i>', compos: { atk: [c('a1')], def: [] } }]);
  assert.doesNotMatch(html, /<b>X|<i>M/);
  assert.doesNotMatch(html, /href="index\.html\?m=m"1/);
});

test('en-tête : « N agents avec données », N calculé (lignes affichées, filtre compris)', () => {
  const n = agentRows(operators, season, maps).length;
  assert.match(renderAgents(operators, season, maps), new RegExp(`<p class="page-sous">[^<]*· ${n} agents avec données</p>`));
  const nDef = agentRows(operators, season, maps).filter(r => r.camp === 'def').length;
  assert.match(renderAgents(operators, season, maps, { camp: 'def' }), new RegExp(`· ${nDef} agents avec données</p>`));
});
