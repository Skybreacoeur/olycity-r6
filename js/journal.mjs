/** Journal des rounds joués (data/journal.json, tiré des replays par scripts/replays.mjs). */

const CAMPS = ['atk', 'def'];

/** Garde les rounds bien formés ; null si le journal est absent ou vide. */
export function lireJournal(brut) {
  const rounds = (brut?.rounds ?? []).filter(r => r && typeof r.map === 'string' && CAMPS.includes(r.camp) && typeof r.gagne === 'boolean');
  return rounds.length ? { maj: brut.maj ?? null, rounds } : null;
}

/** Rounds gagnés / joués pour une map et un camp, sur un bombsite précis ou toute la map. */
export function bilan(journal, slug, camp, site) {
  const rs = (journal?.rounds ?? []).filter(r => r.map === slug && r.camp === camp && (site === undefined || r.site === site));
  return { g: rs.filter(r => r.gagne).length, n: rs.length, depuis: rs.map(r => r.date).filter(Boolean).sort()[0] ?? null };
}

/** Intervalle de Wilson (95 %) d'un taux g / n : honnête avec peu de rounds. pct null si n = 0. */
export function wilson(g, n, z = 1.96) {
  if (!n) return { pct: null, bas: 0, haut: 1 };
  const p = g / n, z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const marge = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { pct: p, bas: Math.max(0, centre - marge), haut: Math.min(1, centre + marge) };
}

/** En dessous : échantillon trop petit pour conclure (map entière / un bombsite dans un camp). */
export const PEU_MAP = 10;
export const PEU_SITE = 5;

/** Notre bilan par map (tous camps), pour le vote : les maps demandées (toutes sinon), les mieux
 *  assurées d'abord (borne basse de Wilson), puis celles sans round, par nom. */
export function bilanMaps(journal, maps, slugs) {
  const liste = (slugs?.length ? slugs.map(s => maps.find(m => m.slug === s)).filter(Boolean) : maps);
  return liste.map(m => {
    const atk = bilan(journal, m.slug, 'atk'), def = bilan(journal, m.slug, 'def');
    const g = atk.g + def.g, n = atk.n + def.n;
    return { slug: m.slug, nom: m.nom, g, n, atk, def, peu: n < PEU_MAP, ...wilson(g, n) };
  }).sort((a, b) => (b.n > 0) - (a.n > 0) || b.bas - a.bas || a.nom.localeCompare(b.nom, 'fr'));
}

/** Bilan d'une map bombsite par bombsite et par camp, avec deux repères quand l'échantillon suffit :
 *  le site le plus sûr en défense (borne basse la plus haute) et l'attaque la plus faible (sous 50 %). */
export function bilanSites(journal, map) {
  const noms = (map?.sites ?? []).map(s => s.nom);
  const parCamp = Object.fromEntries(CAMPS.map(c => [c, noms.map(site => {
    const b = bilan(journal, map.slug, c, site);
    return { site, g: b.g, n: b.n, peu: b.n < PEU_SITE, ...wilson(b.g, b.n) };
  })]));
  const assez = c => parCamp[c].filter(s => !s.peu);
  const defSur = assez('def').sort((a, b) => b.bas - a.bas)[0] ?? null;
  const atkFaible = assez('atk').filter(s => s.pct < 0.5).sort((a, b) => a.pct - b.pct || b.n - a.n)[0] ?? null;
  return { ...parCamp, defSur, atkFaible, n: CAMPS.reduce((t, c) => t + parCamp[c].reduce((u, s) => u + s.n, 0), 0) };
}
