// Équipe OLYCITY : ranks et persos de chacun (data/equipe.json, mis à jour chaque nuit par
// scripts/fetch-equipe.mjs via l'API Arenyze). Fonctions pures, testées sous Node.

/** Id d'agent du site à partir d'un nom d'API (« Jäger » → jager, « Solid Snake » → solidsnake, « Nøkk » → nokk). */
export const idOp = nom => String(nom ?? '').replace(/ø/gi, 'o').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

const PALIERS = ['Cuivre', 'Bronze', 'Argent', 'Or', 'Platine', 'Émeraude', 'Diamant'];
const DIVS = ['V', 'IV', 'III', 'II', 'I'];

/** Division du rank (« V » … « I »), '' pour non classé et Champion. */
export function divisionRank(rank) {
  const r = Number(rank);
  return Number.isInteger(r) && r > 0 && r < 36 ? DIVS[(r - 1) % 5] : '';
}

/** Palier du rank : 0 non classé, 1 Cuivre … 7 Diamant, 8 Champion. */
export function palierRank(rank) {
  const r = Number(rank);
  if (!Number.isInteger(r) || r <= 0) return 0;
  return r >= 36 ? 8 : Math.floor((r - 1) / 5) + 1;
}

/**
 * Nom du rank Siege X à partir du numéro renvoyé par l'API : 0 non classé, 1-35 = 7 paliers
 * de 5 divisions (V → I), 36 Champion. Déduit de l'exemple de la doc (21 ↔ 3035 RP = Platine V),
 * à confirmer sur de vraies données.
 */
export function nomRank(rank) {
  const r = Number(rank);
  if (!Number.isInteger(r) || r <= 0) return 'Non classé';
  if (r >= 36) return 'Champion';
  return `${PALIERS[Math.floor((r - 1) / 5)]} ${DIVS[(r - 1) % 5]}`;
}

const nombre = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const aliasSur = v => typeof v === 'string' && /^[\p{L}\p{N} ._-]{1,24}$/u.test(v.trim());

/** Équipe valide (données venues du réseau : tout est vérifié), sinon null. */
export function lireEquipe(brut) {
  if (!brut || typeof brut !== 'object' || !Array.isArray(brut.joueurs)) return null;
  const joueurs = brut.joueurs.filter(j => j && aliasSur(j.alias)).map(j => {
    const ops = {};
    for (const [id, s] of Object.entries(j.ops ?? {})) {
      if (/^[a-z0-9]+$/.test(id) && s && nombre(s.rounds) !== null && s.rounds > 0) ops[id] = { rounds: s.rounds, kd: nombre(s.kd) };
    }
    const rank = j.rank && typeof j.rank === 'object' ? j.rank : {};
    const file = k => (rank[k] && Number.isInteger(rank[k].rank) ? { rank: rank[k].rank, points: nombre(rank[k].points), matchs: Number.isInteger(rank[k].matchs) && rank[k].matchs >= 0 ? rank[k].matchs : null } : null);
    return { alias: j.alias.trim(), rank: { solo: file('solo'), flex: file('flex') }, ops };
  });
  return joueurs.length ? { maj: typeof brut.maj === 'string' ? brut.maj : null, saisons: Array.isArray(brut.saisons) ? brut.saisons.filter(s => typeof s === 'string') : [], joueurs } : null;
}

/** Meilleur rank d'un joueur (Solo/Duo ou Flex, celui qui a le plus de points). */
export function meilleurRank(j) {
  const l = [j?.rank?.solo, j?.rank?.flex].filter(Boolean);
  return l.sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || b.rank - a.rank)[0] ?? null;
}

/** Aisance d'un joueur sur un agent : rounds joués (échelle log) pondérés par le K/D borné. 0 si jamais joué. */
export function aisance(j, id) {
  const s = j?.ops?.[id];
  if (!s || !(s.rounds > 0)) return 0;
  const kd = Math.min(1.5, Math.max(0.5, s.kd ?? 1));
  return Math.log1p(s.rounds) * kd;
}

/**
 * Qui joue quoi : affecte au plus un joueur par agent (et un agent par joueur) en maximisant
 * l'aisance totale. Recherche exhaustive (≤ 5 agents, ≤ 5 joueurs). Un agent que personne n'a
 * joué reste libre. Renvoie { [idAgent]: joueur }.
 */
export function repartir(ids, joueurs) {
  const ops = (ids ?? []).filter(Boolean);
  const js = (joueurs ?? []).slice(0, 8);
  let meilleur = { score: 0, choix: [] };
  const essai = (i, pris, choix, score) => {
    if (i === ops.length) { if (score > meilleur.score) meilleur = { score, choix: [...choix] }; return; }
    essai(i + 1, pris, [...choix, null], score); // personne sur cet agent
    js.forEach((j, k) => {
      if (pris.has(k)) return;
      const a = aisance(j, ops[i]);
      if (a <= 0) return;
      pris.add(k); essai(i + 1, pris, [...choix, k], score + a); pris.delete(k);
    });
  };
  essai(0, new Set(), [], 0);
  const out = {};
  meilleur.choix.forEach((k, i) => { if (k !== null && k !== undefined) out[ops[i]] = js[k]; });
  return out;
}

/** Saison précédente : Y11S1 → Y10S4, Y11S4 → Y11S3. */
export function saisonPrecedente(code) {
  const m = /^Y(\d+)S(\d)$/.exec(code ?? '');
  if (!m) return null;
  const [y, s] = [Number(m[1]), Number(m[2])];
  return s > 1 ? `Y${y}S${s - 1}` : `Y${y - 1}S4`;
}

/**
 * Fiche d'un joueur à partir des réponses Arenyze (profil + stats d'agents de une ou plusieurs
 * saisons, classé). Rounds additionnés, K/D pondéré par les rounds.
 */
export function ficheJoueur(alias, profil, listesOps) {
  // Un compte peut avoir plusieurs familles de plateforme (PC, console) et plusieurs saisons :
  // on garde la saison la plus récente, puis le profil le mieux classé (pas seulement le 1er de la liste).
  const familles = profil?.stats?.platform_families_full_profiles ?? [];
  const rankDe = id => {
    const fiches = familles.flatMap(f => (f?.board_ids_full_profiles ?? []).filter(b => b?.board_id === id))
      .flatMap(b => b.full_profiles ?? []).filter(fp => fp?.profile && Number.isInteger(fp.profile.rank));
    if (!fiches.length) return null;
    const saison = Math.max(...fiches.map(fp => Number(fp.season_id) || 0));
    const p = fiches.filter(fp => (Number(fp.season_id) || 0) === saison)
      .sort((x, y) => (nombre(y.profile.rank_points) ?? 0) - (nombre(x.profile.rank_points) ?? 0) || y.profile.rank - x.profile.rank)[0].profile;
    const matchs = (nombre(p.wins) ?? 0) + (nombre(p.losses) ?? 0) + (nombre(p.abandon) ?? 0);
    return { rank: p.rank, points: nombre(p.rank_points), matchs };
  };
  const cumul = {};
  for (const liste of listesOps ?? []) {
    for (const o of liste?.operators?.operators ?? []) {
      const id = idOp(o.operator);
      const r = nombre(o.roundsPlayed);
      if (!id || !r) continue;
      const c = cumul[id] ?? (cumul[id] = { rounds: 0, kdPondere: 0 });
      c.rounds += r; c.kdPondere += (nombre(o.kd) ?? 1) * r;
    }
  }
  const ops = Object.fromEntries(Object.entries(cumul).map(([id, c]) => [id, { rounds: c.rounds, kd: Math.round(c.kdPondere / c.rounds * 100) / 100 }]));
  return { alias, rank: { solo: rankDe('ranked_solo'), flex: rankDe('ranked') }, ops };
}
