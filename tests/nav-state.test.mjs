import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import {
  lireUrl, ecrireUrl, resoudreSlug, lireMemoire, memoriser, resoudreEtat,
  voisine, filtrerMaps, raccourci, decrireCible,
} from '../js/nav-state.mjs';

const maps = await loadJson(fileURLToPath(new URL('../data/maps.json', import.meta.url)));

test('lireUrl : map, camp, bombsite (1-based → index), vue, taille de groupe ; valeurs invalides ignorées', () => {
  assert.deepEqual(lireUrl('?m=bank&c=atk&s=2&v=plan&n=3', maps), { slug: 'bank', camp: 'atk', site: 1, vue: 'plan', stack: 3 });
  assert.deepEqual(lireUrl('?m=villa', maps), { slug: 'villa' }); // ancien lien ?m= seul
  assert.deepEqual(lireUrl('', maps), {});
  assert.deepEqual(lireUrl('?m=nope&c=x&s=0&v=carte&n=4', maps), { inconnue: 'nope' });
  assert.deepEqual(lireUrl('?s=-1&s2=3&n=2.5', maps), {});
  assert.deepEqual(lireUrl('?m=&c=def&n=5', maps), { camp: 'def', stack: 5 });
});

test('resoudreSlug : slug exact, ou nom FR / EN sans accents (« banque », « Club House », « forteresse »)', () => {
  assert.equal(resoudreSlug(maps, 'bank'), 'bank');
  assert.equal(resoudreSlug(maps, 'banque'), 'bank');
  assert.equal(resoudreSlug(maps, 'Club House'), 'clubhouse');
  assert.equal(resoudreSlug(maps, 'FORTERESSE'), 'fortress');
  assert.equal(resoudreSlug(maps, 'kafe-dostoievski'), 'kafe');
  assert.equal(resoudreSlug(maps, 'zzz'), null);
  assert.equal(resoudreSlug(maps, '<script>'), null);
  assert.equal(resoudreSlug(maps, ''), null);
});

test('ecrireUrl : query canonique, relue à l’identique par lireUrl', () => {
  assert.equal(ecrireUrl({ slug: 'bank', camp: 'atk', site: 1, vue: 'compos', stack: 2 }), '?m=bank&c=atk&s=2&n=2');
  assert.equal(ecrireUrl({ slug: 'villa', camp: 'def', site: 0, vue: 'plan', stack: 5 }), '?m=villa&c=def&s=1&v=plan&n=5');
  assert.equal(ecrireUrl({ slug: 'kafe', camp: '??', site: -3, stack: 9 }), '?m=kafe&c=def&s=1&n=2');
  const etat = { slug: 'calypso-casino', camp: 'atk', site: 2, vue: 'plan', stack: 3 };
  assert.deepEqual(lireUrl(ecrireUrl(etat), maps), etat);
});

test('lireMemoire / memoriser : JSON abîmé → vide, valeurs invalides retirées, objet d’origine intact', () => {
  assert.deepEqual(lireMemoire(null), {});
  assert.deepEqual(lireMemoire('{oops'), {});
  assert.deepEqual(lireMemoire('[1,2]'), {});
  assert.deepEqual(lireMemoire('{"bank":{"c":"atk","s":1},"villa":{"c":"x","s":-1},"../x":{"c":"def"}}'), { bank: { c: 'atk', s: 1 }, villa: {} });
  const m0 = { bank: { c: 'def', s: 0 } };
  const m1 = memoriser(m0, 'villa', { camp: 'atk', site: 2 });
  assert.deepEqual(m1, { bank: { c: 'def', s: 0 }, villa: { c: 'atk', s: 2 } });
  assert.deepEqual(m0, { bank: { c: 'def', s: 0 } });
  assert.deepEqual(lireMemoire(JSON.stringify(m1)), m1);
});

test('resoudreEtat : l’URL l’emporte sur la mémoire, la mémoire sur les défauts', () => {
  const memoire = { bank: { c: 'atk', s: 2 }, villa: { c: 'def', s: 1 } };
  // Rien : Banque, Défense, 1er bombsite, Compos, duo.
  assert.deepEqual(resoudreEtat({ maps }), { slug: 'bank', camp: 'def', site: 0, vue: 'compos', stack: 2, bannis: [], inconnue: null });
  // Mémoire seule : dernière map + son camp et son bombsite + taille de groupe retenue.
  assert.deepEqual(resoudreEtat({ maps, derniere: 'villa', memoire, stack: '3' }), { slug: 'villa', camp: 'def', site: 1, vue: 'compos', stack: 3, bannis: [], inconnue: null });
  // Ancien lien ?m=bank : la map vient de l'URL, camp et bombsite de la mémoire de Banque.
  assert.deepEqual(resoudreEtat({ maps, url: lireUrl('?m=bank', maps), derniere: 'villa', memoire }), { slug: 'bank', camp: 'atk', site: 2, vue: 'compos', stack: 2, bannis: [], inconnue: null });
  // Lien complet : tout vient de l'URL, même si la mémoire dit autre chose.
  assert.deepEqual(resoudreEtat({ maps, url: lireUrl('?m=bank&c=def&s=1&v=plan&n=5', maps), derniere: 'villa', memoire, stack: '2' }),
    { slug: 'bank', camp: 'def', site: 0, vue: 'plan', stack: 5, bannis: [], inconnue: null });
  // Map inconnue : repli sur la dernière map, signalée.
  const inc = resoudreEtat({ maps, url: lireUrl('?m=nope', maps), derniere: 'kafe' });
  assert.equal(inc.slug, 'kafe'); assert.equal(inc.inconnue, 'nope');
  // Map jamais ouverte : le camp affiché est gardé, bombsite remis au 1er.
  assert.deepEqual(resoudreEtat({ maps, url: { slug: 'oregon' }, memoire, courant: { camp: 'atk', vue: 'plan' } }),
    { slug: 'oregon', camp: 'atk', site: 0, vue: 'plan', stack: 2, bannis: [], inconnue: null });
});

test('voisine : précédente / suivante dans l’ordre du sélecteur, en boucle', () => {
  assert.equal(voisine(maps, 'bank', 1), maps[1].slug);
  assert.equal(voisine(maps, 'bank', -1), maps.at(-1).slug);
  assert.equal(voisine(maps, maps.at(-1).slug, 1), 'bank');
  assert.equal(voisine([], 'bank', 1), null);
});

test('filtrerMaps : nom FR, nom EN, slug, sans accents ; début de mot en premier', () => {
  assert.deepEqual(filtrerMaps(maps, ''), maps.map(m => m.slug));
  assert.equal(filtrerMaps(maps, 'ban')[0], 'bank');
  assert.equal(filtrerMaps(maps, 'BANQUE')[0], 'bank');
  assert.ok(filtrerMaps(maps, 'dosto').includes('kafe'));
  assert.equal(filtrerMaps(maps, 'labo')[0], 'nighthavenlabs');
  assert.equal(filtrerMaps(maps, 'forteresse')[0], 'fortress');
  assert.deepEqual(filtrerMaps(maps, 'zzzz'), []);
});

test('raccourci : / [ ] ← → d a 1-4 ; rien pendant une saisie ni avec Ctrl/Cmd/Alt', () => {
  const k = key => ({ key });
  assert.deepEqual(raccourci(k('/')), { type: 'recherche' });
  assert.deepEqual(raccourci(k('[')), { type: 'map', delta: -1 });
  assert.deepEqual(raccourci(k(']')), { type: 'map', delta: 1 });
  assert.deepEqual(raccourci(k('ArrowLeft')), { type: 'map', delta: -1 });
  assert.deepEqual(raccourci(k('ArrowRight')), { type: 'map', delta: 1 });
  assert.deepEqual(raccourci(k('d')), { type: 'camp', camp: 'def' });
  assert.deepEqual(raccourci(k('A')), { type: 'camp', camp: 'atk' });
  assert.deepEqual(raccourci(k('1')), { type: 'site', index: 0 });
  assert.deepEqual(raccourci(k('4')), { type: 'site', index: 3 });
  assert.equal(raccourci(k('5')), null);
  assert.equal(raccourci(k('x')), null);
  assert.equal(raccourci(k('Enter')), null);
  // Pendant une saisie : aucun raccourci, pas même « / ».
  for (const key of ['/', 'd', 'a', '1', '[', 'ArrowLeft']) assert.equal(raccourci(k(key), { saisie: true }), null, key);
  // Modificateurs : Ctrl+D (favori), Cmd+[ (retour), Alt+← (historique) restent au navigateur.
  assert.equal(raccourci({ key: 'd', ctrlKey: true }), null);
  assert.equal(raccourci({ key: '[', metaKey: true }), null);
  assert.equal(raccourci({ key: 'ArrowLeft', altKey: true }), null);
  assert.equal(raccourci({ key: 'a', isComposing: true }), null);
  // Flèches dans un widget (onglets) : laissées au widget ; [ ] marchent toujours.
  assert.equal(raccourci(k('ArrowRight'), { widget: true }), null);
  assert.deepEqual(raccourci(k(']'), { widget: true }), { type: 'map', delta: 1 });
});

test('decrireCible : champs de saisie, contenteditable, onglets', () => {
  const el = (tagName, attrs = {}, extra = {}) => ({ tagName, getAttribute: n => attrs[n] ?? null, ...extra });
  assert.deepEqual(decrireCible(el('INPUT', { type: 'search' })), { saisie: true, widget: true });
  assert.deepEqual(decrireCible(el('INPUT')), { saisie: true, widget: true });
  assert.deepEqual(decrireCible(el('INPUT', { type: 'checkbox' })), { saisie: false, widget: true });
  assert.deepEqual(decrireCible(el('TEXTAREA')), { saisie: true, widget: false });
  assert.deepEqual(decrireCible(el('DIV', {}, { isContentEditable: true })), { saisie: true, widget: false });
  assert.deepEqual(decrireCible(el('BUTTON', { role: 'tab' })), { saisie: false, widget: true });
  assert.deepEqual(decrireCible(el('BUTTON')), { saisie: false, widget: false });
  assert.deepEqual(decrireCible(el('BODY')), { saisie: false, widget: false });
  assert.deepEqual(decrireCible(null), { saisie: false, widget: false });
});

test('bannis dans l’URL : ?b=mira,kaid lu, réécrit à l’identique ; valeurs invalides et doublons ignorés', () => {
  const u = ecrireUrl({ slug: 'bank', camp: 'def', site: 0, stack: 2, bannis: ['mira', 'kaid'] });
  assert.equal(u, '?m=bank&c=def&s=1&n=2&b=mira,kaid');
  assert.deepEqual(lireUrl(u, maps).bannis, ['mira', 'kaid']);
  assert.deepEqual(lireUrl('?b=Mira,,x;y,mira', maps), { bannis: ['mira'] });
  assert.equal(ecrireUrl({ slug: 'bank', camp: 'def', stack: 2, bannis: [] }), '?m=bank&c=def&s=1&n=2');
  assert.deepEqual(resoudreEtat({ maps, url: lireUrl(u, maps) }).bannis, ['mira', 'kaid']);
});
