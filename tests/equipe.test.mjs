import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idOp, divisionRank, palierRank, nomRank, lireEquipe, meilleurRank, aisance, repartir, saisonPrecedente, ficheJoueur } from '../js/equipe.mjs';

const ops = JSON.parse(readFileSync(new URL('../data/operators.json', import.meta.url), 'utf8'));

test('idOp : chaque nom d’agent du site redonne son id (accents, ø, espaces)', () => {
  for (const o of ops) assert.equal(idOp(o.nom), o.id, o.nom);
  assert.equal(idOp('Jäger'), 'jager');
  assert.equal(idOp('Solid Snake'), 'solidsnake');
});

test('divisionRank : V à I dans un palier, rien pour non classé et Champion', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 18, 0, 36].map(divisionRank), ['V', 'IV', 'III', 'II', 'I', 'III', '', '']);
});

test('palierRank : 0 non classé, 1-5 Cuivre, 21 Platine (5), 35 Diamant (7), 36 Champion (8)', () => {
  assert.deepEqual([0, 1, 5, 6, 21, 35, 36, 'x'].map(palierRank), [0, 1, 1, 2, 5, 7, 8, 0]);
});

test('nomRank : 0 non classé, 21 = Platine V (exemple de la doc : 3035 RP), 36 Champion', () => {
  assert.equal(nomRank(0), 'Non classé');
  assert.equal(nomRank(1), 'Cuivre V');
  assert.equal(nomRank(18), 'Or III');
  assert.equal(nomRank(21), 'Platine V');
  assert.equal(nomRank(35), 'Diamant I');
  assert.equal(nomRank(36), 'Champion');
  assert.equal(nomRank('x'), 'Non classé');
});

test('saisonPrecedente', () => {
  assert.equal(saisonPrecedente('Y11S4'), 'Y11S3');
  assert.equal(saisonPrecedente('Y11S1'), 'Y10S4');
  assert.equal(saisonPrecedente('nope'), null);
});

test('ficheJoueur : ranks Solo/Duo et Flex, rounds additionnés sur 2 saisons, K/D pondéré', () => {
  const profil = { stats: { platform_families_full_profiles: [{ board_ids_full_profiles: [
    { board_id: 'ranked', full_profiles: [{ profile: { rank: 21, rank_points: 3035, wins: 14, losses: 11 } }] },
    { board_id: 'ranked_solo', full_profiles: [{ profile: { rank: 18, rank_points: 2780 } }] }] }] } };
  const s1 = { operators: { operators: [{ operator: 'Jäger', side: 'Defender', roundsPlayed: 30, kd: 1.2 }, { operator: 'Ash', roundsPlayed: 0, kd: 0 }] } };
  const s2 = { operators: { operators: [{ operator: 'Jäger', side: 'Defender', roundsPlayed: 10, kd: 0.8 }] } };
  const f = ficheJoueur('Sky', profil, [s1, s2]);
  assert.deepEqual(f.rank, { solo: { rank: 18, points: 2780, matchs: 0 }, flex: { rank: 21, points: 3035, matchs: 25 } });
  assert.deepEqual(f.ops, { jager: { rounds: 40, kd: 1.1 } });
  assert.deepEqual(meilleurRank(f), { rank: 21, points: 3035, matchs: 25 });
});

test('ficheJoueur : plusieurs plateformes et saisons → saison la plus récente, meilleur profil (pas le 1er)', () => {
  const fp = (saison, rank, pts) => ({ season_id: saison, profile: { rank, rank_points: pts } });
  const profil = { stats: { platform_families_full_profiles: [
    { board_ids_full_profiles: [{ board_id: 'ranked', full_profiles: [fp(44, 0, 0)] }, { board_id: 'ranked_solo', full_profiles: [fp(44, 0, 0)] }] },
    { board_ids_full_profiles: [{ board_id: 'ranked', full_profiles: [fp(43, 20, 3000), fp(44, 12, 2150)] }, { board_id: 'ranked_solo', full_profiles: [fp(44, 11, 2100)] }] }] } };
  assert.deepEqual(ficheJoueur('Liam', profil, []).rank, { solo: { rank: 11, points: 2100, matchs: 0 }, flex: { rank: 12, points: 2150, matchs: 0 } });
  assert.deepEqual(ficheJoueur('X', { stats: { platform_families_full_profiles: [] } }, []).rank, { solo: null, flex: null });
});

test('lireEquipe : rejette ce qui n’est pas sûr (alias, ids, nombres)', () => {
  assert.equal(lireEquipe(null), null);
  assert.equal(lireEquipe({ joueurs: [] }), null);
  const e = lireEquipe({ maj: '2026-12-12', joueurs: [
    { alias: '<script>', ops: {} },
    { alias: 'Sky', rank: { solo: { rank: 18, points: 2780, matchs: -2 }, flex: 'x' }, ops: { jager: { rounds: 40, kd: 1.1 }, 'a b': { rounds: 3 }, ash: { rounds: 0 } } }] });
  assert.equal(e.joueurs.length, 1);
  assert.deepEqual(e.joueurs[0], { alias: 'Sky', rank: { solo: { rank: 18, points: 2780, matchs: null }, flex: null }, ops: { jager: { rounds: 40, kd: 1.1 } } });
});

test('repartir : un joueur par agent, aisance totale maximale ; agent jamais joué laissé libre', () => {
  const a = { alias: 'A', ops: { bandit: { rounds: 100, kd: 1 }, wamai: { rounds: 90, kd: 1 } } };
  const b = { alias: 'B', ops: { bandit: { rounds: 80, kd: 1 } } };
  // Glouton donnerait Bandit à A et rien à B ; l'optimum donne Wamai à A, Bandit à B.
  const r = repartir(['bandit', 'wamai'], [a, b]);
  assert.equal(r.bandit.alias, 'B');
  assert.equal(r.wamai.alias, 'A');
  assert.deepEqual(repartir(['castle'], [a, b]), {});
  assert.equal(aisance(a, 'castle'), 0);
  assert.ok(aisance({ ops: { x: { rounds: 50, kd: 3 } } }, 'x') === aisance({ ops: { x: { rounds: 50, kd: 1.5 } } }, 'x')); // K/D borné
});
