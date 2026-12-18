import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import { wilson, bilanMaps, bilanSites, PEU_SITE } from '../js/journal.mjs';
import { matchVide, lireMatch, actionsMatch, compoDuMatch, renderVueMatch, renderVote, renderBarreMatch } from '../js/match.mjs';
import { renderBilanSites } from '../js/render-map.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const maps = await loadJson(dir + 'maps.json');
const operators = await loadJson(dir + 'operators.json');
const consulat = maps.find(m => m.slug === 'consulate');
const site0 = consulat.sites[0].nom;
const r = (map, camp, site, gagne) => ({ map, camp, site, gagne });
const journal = { rounds: [
  ...Array(6).fill(r('consulate', 'def', site0, true)), r('consulate', 'def', site0, false),
  ...Array(2).fill(r('consulate', 'atk', consulat.sites[2].nom, true)), ...Array(4).fill(r('consulate', 'atk', consulat.sites[2].nom, false)),
  r('villa', 'atk', 'x', true),
] };

test('wilson : fourchette honnête, plus large avec peu de rounds ; n = 0 sans pourcentage', () => {
  const peu = wilson(2, 2), beaucoup = wilson(20, 20);
  assert.equal(peu.pct, 1);
  assert.ok(peu.bas < beaucoup.bas, 'moins sûr avec 2 rounds');
  const w = wilson(5, 9);
  assert.ok(w.bas > 0.26 && w.bas < 0.27 && w.haut > 0.81 && w.haut < 0.82);
  assert.deepEqual(wilson(0, 0), { pct: null, bas: 0, haut: 1 });
});

test('bilanMaps : maps demandées seulement, les mieux assurées d’abord, jamais jouée en dernier', () => {
  const l = bilanMaps(journal, maps, ['bank', 'villa', 'consulate']);
  assert.deepEqual(l.map(m => m.slug), ['consulate', 'villa', 'bank']);
  assert.equal(l[0].n, 13); assert.equal(l[0].g, 8); assert.equal(l[1].peu, true);
  assert.equal(l[2].n, 0);
  assert.equal(bilanMaps(null, maps, ['bank'])[0].n, 0, 'sans journal : rien de cassé');
});

test('bilanSites : par site et par camp, défense sûre et attaque à revoir seulement avec assez de rounds', () => {
  const b = bilanSites(journal, consulat);
  assert.equal(b.def[0].n, 7); assert.equal(b.def[0].g, 6);
  assert.equal(b.defSur.site, site0);
  assert.equal(b.atkFaible.site, consulat.sites[2].nom);
  assert.equal(b.n, 13);
  const petit = bilanSites({ rounds: Array(PEU_SITE - 1).fill(r('consulate', 'atk', site0, false)) }, consulat);
  assert.equal(petit.atkFaible, null, 'moins de 5 rounds : pas de conclusion');
});

test('renderBilanSites : tableau Défense / Attaque, repères, « peu de rounds » ; rien sans journal', () => {
  const html = renderBilanSites(consulat, journal);
  assert.match(html, /<details class="notes bilan-sites">/);
  assert.match(html, /À choisir en défense<\/span> Salle de réunion \/ Bureau du consul : 6 sur 7/);
  assert.match(html, /Attaque à revoir<\/span> Garage \/ Cafétéria : 2 sur 6/);
  assert.match(html, /<span class="num">6 \/ 7<\/span> · <strong class="num">86 %<\/strong>/);
  assert.equal(renderBilanSites(consulat, null), '');
  assert.equal(renderBilanSites(maps.find(m => m.slug === 'bank'), journal), '');
});

test('match : bans plafonnés à 1 par round joué dans le camp, remis à zéro au changement de camp', () => {
  let e = matchVide(maps, 'consulate');
  const [a, b] = [...compoDuMatch(consulat, e).agents].map(x => x.id);
  e = actionsMatch.banFace(e, a);
  assert.deepEqual(e.bansFace, [a]);
  assert.deepEqual(actionsMatch.banFace(e, b).bansFace, [a], 'round 1 : un seul ban');
  e = actionsMatch.roundSuivant(e);
  e = actionsMatch.banFace(e, b);
  assert.deepEqual(e.bansFace, [a, b]);
  assert.deepEqual(actionsMatch.banFace(e, a).bansFace, [b], 'retrait toujours possible');
  e = actionsMatch.changerCamp(e);
  assert.equal(e.camp, 'def'); assert.equal(e.round, 3); assert.equal(e.roundCamp, 1);
  assert.deepEqual(e.bansFace, []); assert.deepEqual(e.nosBans, []);
  assert.equal(actionsMatch.nouveauMatch(e).round, 1);
});

test('match : changer de map repart à zéro mais garde le camp et le vote ; état relu validé', () => {
  let e = { ...matchVide(maps, 'consulate'), camp: 'def', round: 4, roundCamp: 2, bansFace: ['mira'], proposees: ['villa'] };
  e = actionsMatch.map(e, 'bank', maps);
  assert.equal(e.slug, 'bank'); assert.equal(e.camp, 'def'); assert.equal(e.round, 1); assert.deepEqual(e.bansFace, []); assert.deepEqual(e.proposees, ['villa']);
  assert.equal(actionsMatch.map(e, 'inconnue', maps), e);
  const relu = lireMatch({ slug: 'consulate', camp: 'atk', site: 99, round: 3, roundCamp: 9, bansFace: ['ace', 'ace', 'thatcher', '<x>'], nosBans: 'x', proposees: ['villa', 'nope'] }, maps);
  assert.equal(relu.site, 0); assert.equal(relu.roundCamp, 3);
  assert.deepEqual(relu.bansFace, ['ace', 'thatcher']); assert.deepEqual(relu.nosBans, []); assert.deepEqual(relu.proposees, ['villa']);
  assert.equal(lireMatch(null, maps).slug, maps[0].slug);
  assert.equal(lireMatch({ slug: 'nope' }, maps).slug, maps[0].slug);
});

test('vue du match : nos bans (camp adverse), picks avec remplaçant, conseils ; mini-fenêtre sans conseils', () => {
  let e = matchVide(maps, 'consulate');
  e = actionsMatch.banFace(e, 'ace');
  const html = renderVueMatch(consulat, operators, journal, e);
  for (const id of consulat.bans.def) assert.match(html, new RegExp(`data-notre="${id}"`));
  assert.match(html, /<strong class="m-nom">Thermite<\/strong><span class="m-alaplace">à la place de Ace<\/span>/);
  assert.match(html, /Bannis en face <span class="num">1\/1<\/span>/);
  assert.match(html, /class="m-conseils"/);
  assert.doesNotMatch(html, /Chez nous/, 'aucun round sur ce site');
  assert.match(renderVueMatch(consulat, operators, journal, actionsMatch.site(e, 2)), /<span class="num">2 sur 6<\/span> rounds gagnés ici en attaque/);
  const mini = renderVueMatch(consulat, operators, journal, e, { compact: true });
  assert.match(mini, /m-compact/); assert.doesNotMatch(mini, /m-conseils/);
  assert.match(renderBarreMatch(maps, consulat, e), /<option value="consulate" selected>Consulat<\/option>/);
});

test('vote : maps proposées classées par notre bilan, jamais jouée signalée, échappement', () => {
  const e = { ...matchVide(maps, 'consulate'), proposees: ['bank', 'consulate'] };
  const html = renderVote(maps, journal, e);
  assert.match(html, /<details class="m-vote" open>/);
  assert.ok(html.indexOf('<span class="v-nom">Consulat') < html.indexOf('<span class="v-nom">Banque'));
  assert.match(html, /jamais jouée chez nous/);
  assert.match(html, /data-proposer="bank" aria-pressed="true"/);
  assert.doesNotMatch(renderVote(maps, journal, matchVide(maps)), /v-liste/);
});
