import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { lireEntete, siteFrancais, versRound, MAPS_REPLAY } from '../scripts/replay-lib.mjs';
import { lireJournal, bilan } from '../js/journal.mjs';
import { renderResultats } from '../js/render-map.mjs';

const lire = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const maps = lire('data/maps.json');
const operators = lire('data/operators.json');
const table = lire('scripts/sites-replay.json');

/** En-tête « dissect » synthétique : magie puis paires [u64 longueur][texte]. */
function entete(paires) {
  const parts = [Buffer.from('dissect', 'latin1'), Buffer.from([0])];
  for (const t of paires.flat()) {
    const b = Buffer.from(t, 'utf8'), n = Buffer.alloc(8);
    n.writeBigUInt64LE(BigInt(b.length));
    parts.push(n, b);
  }
  return Buffer.concat([...parts, Buffer.alloc(16)]);
}
const joueur = (nom, team, role) => [['playerid', '1'], ['playername', nom], ['team', String(team)], ['rolename', role]];
const ROUND = [
  ...joueur('PseudoNico', 1, 'THATCHER'), ...joueur('Inconnu', 0, 'BANDIT'), ...joueur('PseudoLiam', 1, 'ACE'),
  ['version', 'Y11S4'], ['datetime', '2026-12-15-01-41-15'], ['matchtype', '2'], ['worldid', '417890697769'],
  ['gamemodeid', '327933806'], ['roundnumber', '0'], ['startingteamscore0', '0'], ['startingteamscore1', '0'],
  ['maxnbplayersperteam', '5'], ['id', '6ec3b13a-7a40'], ['teamscore0', '0'], ['teamscore1', '1'],
];
const alias = { pseudonico: 'Nico', pseudoliam: 'Liam' };

test('replays : en-tête lu, joueurs regroupés, propriétés de la partie', () => {
  const { props, joueurs } = lireEntete(entete(ROUND));
  assert.equal(joueurs.length, 3);
  assert.deepEqual(joueurs[2], { playerid: '1', playername: 'PseudoLiam', team: '1', rolename: 'ACE' });
  assert.equal(props.worldid, '417890697769');
  assert.equal(props.teamscore1, '1');
  assert.throws(() => lireEntete(Buffer.from('pas un replay')));
});

test('replays : un round → nos joueurs en alias seulement, camp, victoire, site traduit', () => {
  const r = versRound(lireEntete(entete(ROUND)), { site: '2F Master Office | 2F R6 Room', maps, operators, alias, table });
  assert.deepEqual(r, { id: '6ec3b13a-0', date: '2026-12-15T01:41', map: 'lair', site: 'Contrôle principal / Salle R6',
    camp: 'atk', gagne: true, classe: true, agents: { Nico: 'thatcher', Liam: 'ace' } });
  assert.ok(!JSON.stringify(r).includes('Pseudo') && !JSON.stringify(r).includes('Inconnu'), 'aucun pseudo publié');
  const perso = ROUND.map(([k, v]) => [k, k === 'matchtype' ? '4' : v]);
  assert.equal(versRound(lireEntete(entete(perso)), { maps, operators, alias, table }), null, 'partie perso exclue');
  const autreMode = ROUND.map(([k, v]) => [k, k === 'gamemodeid' ? '2838806006' : v]);
  assert.equal(versRound(lireEntete(entete(autreMode)), { maps, operators, alias, table }), null, 'mode otage exclu');
});

test('replays : sites anglais → bombsites du site (table, sinon étage unique)', () => {
  const m = slug => maps.find(x => x.slug === slug);
  assert.equal(siteFrancais(m('clubhouse'), '2F Gym | 2F Bedroom', table), 'Chambre / Salle de sport');
  assert.equal(siteFrancais(m('clubhouse'), '2F Bedroom | 2F Gym', table), 'Chambre / Salle de sport', 'ordre indifférent');
  assert.equal(siteFrancais(m('kafe'), '3F Bar | 3F Cocktail Lounge', table), 'Bar / Salon cocktail');
  assert.equal(siteFrancais(m('oregon'), 'B Laundry Room | B Supply Room', {}), 'Buanderie / Réserve', 'étage unique');
  assert.equal(siteFrancais(m('clubhouse'), '2F Inconnue | 2F Autre', {}), null, 'deux sites au même étage : pas de devinette');
  for (const [slug, cles] of Object.entries(table)) {
    if (slug.startsWith('_')) continue;
    const map = m(slug);
    assert.ok(map, `${slug} : map inconnue`);
    for (const nom of Object.values(cles)) assert.ok(map.sites.some(s => s.nom === nom), `${slug} : « ${nom} » absent des bombsites`);
  }
  for (const slug of new Set(Object.values(MAPS_REPLAY))) assert.ok(m(slug), `MAPS_REPLAY : ${slug} inconnu`);
});

test('journal : bilan par bombsite et camp, ligne « Chez nous »', () => {
  const j = lireJournal({ maj: 'x', rounds: [
    { map: 'lair', camp: 'atk', site: 'A', gagne: true, date: '2026-12-15T01:00' },
    { map: 'lair', camp: 'atk', site: 'A', gagne: false, date: '2026-12-10T20:00' },
    { map: 'lair', camp: 'atk', site: 'B', gagne: true, date: '2026-12-12T20:00' },
    { map: 'lair', camp: 'def', site: 'A', gagne: true, date: '2026-12-12T20:00' },
    { map: 'lair', camp: 'nimporte', gagne: true },
  ] });
  assert.equal(j.rounds.length, 4);
  assert.deepEqual(bilan(j, 'lair', 'atk', 'A'), { g: 1, n: 2, depuis: '2026-12-10T20:00' });
  assert.deepEqual(bilan(j, 'lair', 'atk'), { g: 2, n: 3, depuis: '2026-12-10T20:00' });
  assert.equal(lireJournal({ rounds: [] }), null);
  const html = renderResultats({ site: bilan(j, 'lair', 'atk', 'A'), map: bilan(j, 'lair', 'atk') }, 'atk');
  assert.match(html, /1 gagné sur 2 rounds<\/strong> sur ce bombsite en attaque/);
  assert.match(html, /Sur la map : 2 sur 3 rounds depuis le 10 déc\./);
  assert.match(renderResultats({ site: { g: 0, n: 0 }, map: { g: 1, n: 1 } }, 'def'), /Aucun round joué sur ce bombsite en défense\. Sur la map : 1 sur 1 round\./);
  assert.equal(renderResultats({ site: { n: 0 }, map: { n: 0 } }, 'atk'), '');
});

test('journal publié : seulement nos alias, maps et bombsites connus', { skip: !existsSync(new URL('../data/journal.json', import.meta.url)) }, () => {
  const j = lire('data/journal.json');
  const nos = new Set(lire('data/equipe.json').joueurs.map(p => p.alias));
  for (const r of j.rounds) {
    const map = maps.find(m => m.slug === r.map);
    assert.ok(map, `${r.id} : map ${r.map}`);
    assert.ok(r.site === null || map.sites.some(s => s.nom === r.site), `${r.id} : site ${r.site}`);
    for (const [qui, op] of Object.entries(r.agents)) {
      assert.ok(nos.has(qui), `${r.id} : « ${qui} » n'est pas un alias de l'équipe`);
      assert.ok(op === null || operators.some(o => o.id === op), `${r.id} : agent ${op}`);
    }
    assert.deepEqual(Object.keys(r).sort(), ['agents', 'camp', 'classe', 'date', 'gagne', 'id', 'map', 'site']);
  }
});
