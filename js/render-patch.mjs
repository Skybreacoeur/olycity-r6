// Rendu de la page Patch : changements de saison en liste compacte (fonctions pures, texte échappé).
import { escapeHtml as esc, safeUrl } from './html.mjs';
import { badge, findOp } from './badge.mjs';

/** Période des chiffres de changements de saison. */
export const PERIODE_CHANGES = 'Y11S4';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** Type affiché pour les changements qui ne sont ni un agent ni une map. */
const TYPES = { 'mbz-19': 'Arme', shotguns: 'Armes', classe: 'Classé' };

export function dateFr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return esc(iso);
  const j = Number(m[3]);
  return `${j === 1 ? '1er' : j} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}

/** Nature d'un changement : agent (badge), map (lien vers l'outil), sinon type texte. */
export function typeChangement(c, operators, maps) {
  if (findOp(operators, c.id)) return { type: 'Agent' };
  const map = (maps ?? []).find(m => m.slug === c.id);
  if (map) return { type: 'Map', map };
  return { type: TYPES[c.id] ?? 'Jeu' };
}

/** Page Patch : en-tête de saison, une ligne par changement, source et période. */
export function renderPatch(season, operators = [], maps = []) {
  const url = safeUrl(season?.url);
  const src = url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(season.source)}</a>` : esc(season?.source);
  const lignes = (season?.changements ?? []).map(c => {
    const { type, map } = typeChangement(c, operators, maps);
    const icone = type === 'Agent' ? badge(operators, c.id, { size: 48, cls: 'badge-change' }) : `<span class="change-type" aria-hidden="true">${esc(type)}</span>`;
    // Changement venu d'un patch de mi-saison : sa propre source, en lien.
    const u = safeUrl(c.url);
    const propre = u && c.source ? ` <a class="change-lien" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(c.source)}</a>` : '';
    const lien = map && /^[\w-]+$/.test(map.slug) ? ` <a class="change-lien" href="index.html?m=${esc(map.slug)}">Voir ${esc(map.nom)}</a>` : '';
    return `<li class="change" data-change="${esc(c.id)}" data-type="${esc(type)}">${icone}
      <div class="change-texte"><h2 class="change-titre"><span class="sr-only">${esc(type)} : </span>${esc(c.titre)}</h2><p>${esc(c.texte)}${lien}${propre}</p></div></li>`;
  }).join('');
  return `<header class="page-tete"><h1>Patch ${esc(season?.saison)}</h1>
      <p class="page-sous">${esc(season?.nom)} · sortie le <time datetime="${esc(season?.sortie)}">${dateFr(season?.sortie)}</time>${season?.nouvelAgent ? '' : ' · pas de nouvel agent'}</p></header>
    <ul class="changes-liste">${lignes}</ul>
    <p class="prov patch-prov"><span class="src">${src}</span> <span class="periode">· ${esc(PERIODE_CHANGES)}</span></p>`;
}
