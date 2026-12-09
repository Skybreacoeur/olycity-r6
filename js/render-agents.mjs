// Rendu de la page agents. Fonctions pures : données en entrée, chaîne en sortie.
import { escapeHtml as esc, safeUrl } from './html.mjs';
import { badge, findOp } from './badge.mjs';

const CAMP_LABEL = { atk: 'Attaque', def: 'Défense' };
const CHANGES = ['doc', 'thunderbird', 'mbz-19', 'shotguns'];
/** Période des chiffres de changements de saison (partagée avec l'accueil). */
export const PERIODE_CHANGES = 'Y11S4, page officielle du 1er décembre 2026';
const TOP = 8;

/** Agents les plus présents dans les compos d'un camp (compos où l'agent est titulaire). */
export function topOperators(operators, maps, camp, limit = TOP) {
  const nom = id => (operators ?? []).find(o => o.id === id)?.nom ?? id;
  const stats = new Map();
  for (const m of maps ?? []) {
    for (const compo of m.compos?.[camp] ?? []) {
      for (const a of compo.agents ?? []) {
        const s = stats.get(a.id) ?? { id: a.id, nom: nom(a.id), count: 0, maps: [] };
        s.count += 1;
        if (!s.maps.some(x => x.slug === m.slug)) s.maps.push({ slug: m.slug, nom: m.nom });
        stats.set(a.id, s);
      }
    }
  }
  return [...stats.values()]
    .sort((x, y) => y.count - x.count || x.nom.localeCompare(y.nom, 'fr'))
    .slice(0, limit);
}

function link(url, label) {
  const u = safeUrl(url);
  return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : esc(label);
}

function renderChanges(season, operators) {
  const items = (season?.changements ?? []).filter(c => CHANGES.includes(c.id));
  if (!items.length) return '';
  const src = link(season.url, season.source ?? 'Source officielle');
  return `<section class="bloc changes" aria-labelledby="h-changes"><h2 id="h-changes">Ce qui change cette saison</h2>
    <ul class="changes-liste">${items.map(c => `<li class="change" data-change="${esc(c.id)}">
      ${findOp(operators, c.id) ? badge(operators, c.id, { size: 56, cls: 'badge-change' }) : ''}
      <div class="change-texte"><h3>${esc(c.titre)}</h3><p>${esc(c.texte)}</p></div></li>`).join('')}</ul>
    <p class="prov"><span class="src">${src}</span> <span class="periode">· ${esc(PERIODE_CHANGES)}</span></p></section>`;
}

function renderBanBars(season, operators) {
  const bans = season?.bans ?? {};
  const camps = ['atk', 'def'].filter(c => (bans[c]?.taux ?? []).length);
  if (!camps.length) return '';
  const blocs = camps.map(c => {
    const b = bans[c];
    const rows = b.taux.map(t => `<li class="ban-ligne">${badge(operators, t.id, { size: 32 })}<span class="ban-nom" aria-hidden="true">${esc(t.nom)}</span>
      <span class="ban-piste"><span class="ban-barre" role="meter" aria-label="${esc(t.nom)} : ${esc(t.pct)} % de bans" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${esc(t.pct)}" style="width:${Math.max(0, Math.min(100, Number(t.pct) || 0))}%"></span></span>
      <span class="ban-pct num">${esc(t.pct)} %</span></li>`).join('');
    return `<div class="bans-bloc" data-camp="${c}"><h3>${CAMP_LABEL[c]}</h3><ul class="ban-liste">${rows}</ul>
      <p class="prov"><span class="src">${link(b.url, b.source ?? 'Source')}</span> <span class="periode">· ${esc(b.periode)}</span></p></div>`;
  });
  return `<section class="bloc bans-top" aria-labelledby="h-bans-top"><h2 id="h-bans-top">Les plus bannis</h2>
    <p class="intro">Taux de ban officiels, relevés en ${esc(season.bans.atk?.periode ?? season.bans.def?.periode)}.</p>
    <div class="bans-grille">${blocs.join('')}</div></section>`;
}

function renderConseilles(operators, maps) {
  const blocs = ['atk', 'def'].map(c => {
    const top = topOperators(operators, maps, c);
    if (!top.length) return '';
    return `<div class="conseil-bloc" data-camp="${c}"><h3>${CAMP_LABEL[c]}</h3><ol class="conseil-liste">${top.map(t => `<li class="conseil">
      ${badge(operators, t.id, { size: 48 })}<strong class="conseil-nom" aria-hidden="true">${esc(t.nom)}</strong> <span class="conseil-n num">${esc(t.count)} ${t.count > 1 ? 'compos' : 'compo'}</span>
      <span class="conseil-maps">${t.maps.map(m => /^[\w-]+$/.test(m.slug) ? `<a href="map.html?m=${esc(m.slug)}">${esc(m.nom)}</a>` : esc(m.nom)).join(', ')}</span></li>`).join('')}</ol></div>`;
  }).join('');
  if (!blocs) return '';
  return `<section class="bloc conseilles" aria-labelledby="h-conseilles"><h2 id="h-conseilles">Agents conseillés sur nos maps</h2>
    <p class="intro"><span class="tag-olycity">Choix OLYCITY d'après nos compos</span> Nombre de compos où l'agent est titulaire, avec les maps concernées.</p>
    <div class="conseil-grille">${blocs}</div></section>`;
}

/** Page agents : changements de saison, taux de ban officiels, agents conseillés. */
export function renderAgents(operators, season, maps) {
  return `<header class="agents-tete"><p class="map-en">${esc(season?.saison ?? '')}${season?.nom ? ' · ' + esc(season.nom) : ''}</p><h1>Agents</h1></header>
    ${renderChanges(season, operators)}${renderBanBars(season, operators)}${renderConseilles(operators, maps)}`;
}
