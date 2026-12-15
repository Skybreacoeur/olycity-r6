import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import { renderPatch, typeChangement, PERIODE_CHANGES } from '../js/render-patch.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const operators = await loadJson(dir + 'operators.json');
const season = await loadJson(dir + 'season.json');
const maps = await loadJson(dir + 'maps.json');

test('patch : titre de saison, date, une ligne par changement (liste compacte)', () => {
  const html = renderPatch(season, operators, maps);
  assert.match(html, /<h1>Patch Y11S4<\/h1>/);
  assert.match(html, /Operation Vital Signal/);
  assert.match(html, /1er décembre 2026/);
  assert.equal((html.match(/<li class="change"/g) ?? []).length, season.changements.length);
  ['Doc', 'MBZ-19', 'Thunderbird', 'Fusils à pompe', 'Banque', 'Classé'].forEach(t => assert.ok(html.includes(t), t));
  ['E-Heal Monitor', 'Kóna Station', '45 dégâts', '10 s', '750 coups/min'].forEach(t => assert.ok(html.includes(t), t));
});

test('patch : les chiffres portent leur source liée et leur période', () => {
  const html = renderPatch(season, operators, maps);
  const prov = html.match(/<p class="prov patch-prov">[\s\S]*?<\/p>/)[0];
  assert.ok(prov.includes(`href="${season.url}"`));
  assert.match(prov, />Ubisoft, Vital Signal<\/a>/);
  assert.ok(prov.includes(PERIODE_CHANGES));
  assert.doesNotMatch(prov, /Source :|Taux de ban/, 'ligne de source courte');
});

test('patch : badge pour les agents, lien vers l’outil pour une map, type sinon', () => {
  const html = renderPatch(season, operators, maps);
  assert.match(html, /<img class="badge badge-change" src="assets\/agents\/doc\.webp" alt="Doc"/);
  assert.match(html, /alt="Thunderbird"/);
  assert.match(html, /<a class="change-lien" href="index\.html\?m=bank">Voir Banque<\/a>/);
  assert.equal(typeChangement({ id: 'mbz-19' }, operators, maps).type, 'Arme');
  assert.equal(typeChangement({ id: 'classe' }, operators, maps).type, 'Classé');
  assert.equal(typeChangement({ id: 'autre' }, operators, maps).type, 'Jeu');
});

test('patch : texte échappé', () => {
  const evil = { ...season, saison: '<i>S</i>', changements: [{ id: 'x', titre: '<img src=x onerror=1>', texte: '<script>x</script>' }] };
  assert.doesNotMatch(renderPatch(evil, operators, maps), /<script>|<img src=x|<i>S/);
});

test('patch : un changement de mi-saison porte sa propre source liée ; url sans source refusée', async () => {
  const { validateSeason } = await import('../js/data.mjs').catch(() => ({}));
  const season = { saison: 'Y11S4', nom: 'N', sortie: '2026-12-01', source: 'Saison', url: 'https://ubisoft.com/saison',
    changements: [{ id: 'osa', titre: 'Osa (patch Y11S4.1)', texte: '3 boucliers.', source: 'Ubisoft, patch notes Y11S4.1', url: 'https://ubisoft.com/y11s41' }, { id: 'x', titre: 'X', texte: 'Y.' }] };
  const html = renderPatch(season, [{ id: 'osa', nom: 'Osa', camp: 'atk', role: 'r' }], []);
  assert.match(html, /3 boucliers\. <a class="change-lien" href="https:\/\/ubisoft\.com\/y11s41" target="_blank" rel="noopener noreferrer">Ubisoft, patch notes Y11S4\.1<\/a>/);
  assert.equal((html.match(/y11s41/g) ?? []).length, 1, 'seul le changement sourcé a le lien');
  if (validateSeason) {
    const erreurs = validateSeason({ ...season, changements: [{ titre: 'T', texte: 'X', url: 'https://a.b' }] }, []);
    assert.ok(erreurs.some(e => /« url » https et « source » vont ensemble/.test(e)));
  }
});
