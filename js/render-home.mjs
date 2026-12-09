// Rendus de l'accueil : bloc de saison et grille des maps (fonctions pures, texte échappé).
import { escapeHtml as e, safeUrl } from './html.mjs';
import { PERIODE_CHANGES } from './render-agents.mjs';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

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

function bansCamp(camp, label, b) {
  const items = (b?.taux ?? []).map(t =>
    `<li class="ban"><span class="ban-nom">${e(t.nom)}</span> <span class="ban-pct num">${e(t.pct)} %</span></li>`).join('');
  return `<div class="bans-camp" data-camp="${camp}"><h3 class="camp-label">${label}</h3><ul class="bans-liste">${items}</ul></div>`;
}

export function renderSeason(season) {
  const changes = (season.changements ?? []).map(c =>
    `<li class="changement"><h3>${e(c.titre)}</h3><p>${e(c.texte)}</p></li>`).join('');
  const bans = season.bans ?? {};
  const ref = bans.atk ?? bans.def ?? {};
  return `<section class="bloc saison" aria-labelledby="saison-titre">
  <p class="eyebrow">Saison en cours</p>
  <h1 id="saison-titre">${e(season.saison)} · ${e(season.nom)}</h1>
  <p class="saison-date">Sortie le <time datetime="${e(season.sortie)}">${dateFr(season.sortie)}</time>${season.nouvelAgent ? '' : ' · pas de nouvel agent'}</p>
  <ul class="changements">${changes}</ul>
  <p class="bloc-prov saison-prov">Source : ${sourceLink(season)} · <span class="periode">${e(PERIODE_CHANGES)}</span></p>
</section>
<section class="bloc bans" aria-labelledby="bans-titre">
  <h2 id="bans-titre">Taux de ban officiels</h2>
  <p class="bloc-prov">Période : <strong>${e(ref.periode)}</strong> (saison précédente, pas Y11S4). Source : ${sourceLink(ref)}.</p>
  ${bansCamp('atk', 'Attaque', bans.atk)}
  ${bansCamp('def', 'Défense', bans.def)}
</section>`;
}

function thumb(map) {
  const etages = (map.etages ?? []).filter(x => x.image);
  const f = etages.find(x => x.id === 'rdc') ?? etages[0];
  return f ? `<img class="map-thumb" src="${e(f.image)}" alt="" loading="lazy" width="320" height="180" onerror="this.remove()">` : '';
}

export function renderMapGrid(maps) {
  const cards = maps.map(m => `<li class="map-card"><a href="map.html?m=${encodeURIComponent(m.slug)}">
  <span class="map-thumb-wrap">${thumb(m)}</span>
  <span class="map-card-body"><span class="map-nom">${e(m.nom)}</span>${m.pro ? '<span class="badge-pro">Pro</span>' : ''}</span>${m.slug === 'bank' ? '<span class="map-note">Nouvelle entrée Alley Access</span>' : ''}
</a></li>`).join('\n');
  return `<ul class="map-grid">\n${cards}\n</ul>`;
}
