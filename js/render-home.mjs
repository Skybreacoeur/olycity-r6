// Rendus de l'accueil : grille des maps, bloc de saison et bans officiels (fonctions pures, texte échappé).
import { escapeHtml as e, safeUrl } from './html.mjs';
import { badge } from './badge.mjs';
import { PERIODE_CHANGES } from './render-agents.mjs';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** Maps mises en avant (changement de la saison), avec leur mention. */
const A_LA_UNE = { bank: 'Nouvelle entrée Alley Access' };
const TOP_BANS = 5;

function dateFr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return e(iso);
  const j = Number(m[3]);
  return `${j === 1 ? '1er' : j} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}

function sourceLink(b) {
  const url = safeUrl(b.url);
  return url ? `<a href="${e(url)}" rel="noopener">${e(b.source)}</a>` : e(b.source);
}

const localImg = v => safeUrl(v) || (typeof v === 'string' && /^assets\/[\w./-]+$/.test(v) && !v.includes('..') ? v : '');

function bansCamp(camp, label, b, operators) {
  const items = (b?.taux ?? []).slice(0, TOP_BANS).map(t =>
    `<li class="ban">${badge(operators, t.id, { size: 40 })}<span class="ban-nom" aria-hidden="true">${e(t.nom)}</span> <span class="ban-pct num">${e(t.pct)} %</span></li>`).join('');
  return `<div class="bans-camp" data-camp="${camp}"><h3 class="camp-label">${label}</h3><ol class="bans-liste">${items}</ol></div>`;
}

/** Saison en cours (changements sourcés) puis taux de ban officiels avec badges d'agents. */
export function renderSeason(season, operators = []) {
  const changes = (season.changements ?? []).map(c =>
    `<li class="changement"><h3>${e(c.titre)}</h3><p>${e(c.texte)}</p></li>`).join('');
  const bans = season.bans ?? {};
  const ref = bans.atk ?? bans.def ?? {};
  return `<section class="bloc saison" aria-labelledby="saison-titre">
  <div class="saison-tete">
    <h2 id="saison-titre">${e(season.saison)} · ${e(season.nom)}</h2>
    <p class="saison-date">Sortie le <time datetime="${e(season.sortie)}">${dateFr(season.sortie)}</time>${season.nouvelAgent ? '' : ' · pas de nouvel agent'}</p>
  </div>
  <ul class="changements">${changes}</ul>
  <p class="bloc-prov saison-prov">Source : ${sourceLink(season)} · <span class="periode">${e(PERIODE_CHANGES)}</span></p>
</section>
<section class="bloc bans" aria-labelledby="bans-titre">
  <div class="bans-tete">
    <h2 id="bans-titre">Les plus bannis</h2>
    <p class="bloc-prov">Période : <strong>${e(ref.periode)}</strong> (saison précédente, pas Y11S4). Source : ${sourceLink(ref)}.</p>
    <p class="bans-plus"><a href="agents.html">Tous les taux sur la page Agents</a></p>
  </div>
  ${bansCamp('atk', 'Attaque', bans.atk, operators)}
  ${bansCamp('def', 'Défense', bans.def, operators)}
</section>`;
}

function visuel(map, une) {
  const src = localImg(une ? map.visuel ?? map.vignette : map.vignette ?? map.visuel);
  if (src) return `<img class="map-visuel" src="${e(src)}" alt="" loading="lazy" decoding="async" width="${une ? 1600 : 640}" height="${une ? 900 : 360}" onerror="this.remove()">`;
  // Repli : plan du RDC si la map n'a pas de visuel.
  const etages = (map.etages ?? []).filter(x => x.image);
  const f = etages.find(x => x.id === 'rdc') ?? etages[0];
  const plan = f && localImg(f.image);
  return plan ? `<img class="map-visuel map-visuel-plan" src="${e(plan)}" alt="" loading="lazy" decoding="async" width="640" height="360" onerror="this.remove()">` : '';
}

/** Grille des maps du pool : visuel officiel, nom FR posé dessus, badge « Pro ». */
export function renderMapGrid(maps) {
  const cards = maps.map(m => {
    const une = Object.hasOwn(A_LA_UNE, m.slug);
    return `<li class="map-card${une ? ' map-card-une' : ''}"><a href="map.html?m=${encodeURIComponent(m.slug)}">
  ${visuel(m, une)}
  <span class="map-card-texte"><span class="map-nom">${e(m.nom)}</span>${une ? `<span class="map-note">${e(A_LA_UNE[m.slug])}</span>` : ''}</span>${m.pro ? '<span class="badge-pro">Pro</span>' : ''}
</a></li>`;
  }).join('\n');
  return `<ul class="map-grid">\n${cards}\n</ul>`;
}
