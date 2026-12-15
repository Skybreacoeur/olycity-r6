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
