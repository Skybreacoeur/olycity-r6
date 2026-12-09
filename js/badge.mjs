// Badges d'agents partagés par les rendus (fonctions pures, texte échappé).
import { escapeHtml as esc, safeUrl } from './html.mjs';

export const findOp = (operators, id) => (operators ?? []).find(o => o.id === id);
export const opName = (operators, id) => findOp(operators, id)?.nom ?? id;

/** Chemin d'icône accepté : https ou fichier local sous assets/. */
function iconeSure(icone) {
  return safeUrl(icone) || (typeof icone === 'string' && /^assets\/[\w./-]+$/.test(icone) && !icone.includes('..') ? icone : '');
}

/** Badge officiel d'un agent : <img> (alt = nom de l'agent, chargement différé),
 *  ou initiale dans un carré si le badge manque. `size` = taille affichée en px. */
export function badge(operators, id, { size = 40, cls = '' } = {}) {
  const op = findOp(operators, id);
  const nom = op?.nom ?? id;
  const src = iconeSure(op?.icone);
  const c = `badge${cls ? ' ' + cls : ''}`;
  return src
    ? `<img class="${c}" src="${esc(src)}" alt="${esc(nom)}" width="${size}" height="${size}" loading="lazy" decoding="async">`
    : `<span class="${c} badge-vide" role="img" aria-label="${esc(nom)}">${esc(Array.from(String(nom))[0] ?? '?').toUpperCase()}</span>`;
}
