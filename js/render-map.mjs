// Rendu HTML d'une page de map. Fonctions pures : données en entrée, chaîne en sortie.
import { escapeHtml as esc, safeUrl } from './html.mjs';

const CAMP_LABEL = { atk: 'Attaque', def: 'Défense' };
const CAMP_ORDER = ['def', 'atk'];

const opName = (operators, id) => (operators ?? []).find(o => o.id === id)?.nom ?? id;

/** Provenance d'un chiffre ou d'un conseil : source + période liées, ou tag « Choix OLYCITY ». */
function provenance(obj) {
  if (!obj) return '';
  const parts = [];
  if (obj.source) {
    const label = esc(obj.source);
    const url = safeUrl(obj.url);
    const src = url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
    parts.push(`<span class="src">${src}${obj.periode ? ` <span class="periode">· ${esc(obj.periode)}</span>` : ''}</span>`);
  } else if (obj.periode) {
    parts.push(`<span class="periode">${esc(obj.periode)}</span>`);
  }
  if (obj.origine === 'OLYCITY') parts.push('<span class="tag-olycity">Choix OLYCITY</span>');
  else if (obj.origine && !obj.source) parts.push(`<span class="src">${esc(obj.origine)}</span>`);
  return parts.length ? `<span class="prov">${parts.join(' ')}</span>` : '';
}

function opTile(operators, id) {
  const op = (operators ?? []).find(o => o.id === id);
  const nom = op?.nom ?? id;
  const icone = safeUrl(op?.icone) || (op?.icone && /^assets\/[\w./-]+$/.test(op.icone) ? op.icone : '');
  return icone
    ? `<img class="op-tile" src="${esc(icone)}" alt="" width="40" height="40" loading="lazy">`
    : `<span class="op-tile" aria-hidden="true">${esc(Array.from(nom)[0] ?? '?').toUpperCase()}</span>`;
}

/** Une composition : 5 agents, leur poste, et leurs remplaçants si l'agent est banni.
 *  `etage` (facultatif) : libellé de l'étage du bombsite, affiché comme sur le plan. */
export function renderCompo(compo, camp, operators, etage) {
  const agents = (compo.agents ?? []).map(a => {
    const alt = (a.alt ?? []).map(id => esc(opName(operators, id))).join(', ');
    return `<li class="agent">${opTile(operators, a.id)}
      <span class="agent-body"><strong class="agent-nom">${esc(opName(operators, a.id))}</strong>
      <span class="agent-poste">${esc(a.poste)}</span>
      ${alt ? `<span class="agent-alt">si banni : ${alt}</span>` : ''}</span></li>`;
  }).join('');
  return `<article class="compo" data-camp="${esc(camp)}">
    <header class="compo-tete"><h3 class="compo-site">${etage ? `<span class="compo-etage">${esc(etage)}</span> ` : ''}${esc(compo.site)}</h3>${provenance(compo)}</header>
    <ul class="agents">${agents}</ul></article>`;
}

function renderBans(map, operators) {
  const bans = map.bans ?? {};
  const blocs = CAMP_ORDER.filter(c => (bans[c] ?? []).length).map(c => `
    <div class="bans-camp" data-camp="${c}"><span class="camp-label">${CAMP_LABEL[c]}</span>
    <ul class="chips">${bans[c].map(id => `<li class="chip">${esc(opName(operators, id))}</li>`).join('')}</ul></div>`);
  if (!blocs.length) return '';
  return `<section class="bloc bans" aria-labelledby="h-bans"><h2 id="h-bans">Bans conseillés</h2>
    ${blocs.join('')}<p class="bans-regle">Un ban retire l'agent aux deux équipes : nos bans visent des agents absents de nos compos sur cette map.</p>
    <p class="bloc-prov">${provenance(bans)}</p></section>`;
}

/** Légende du plan pour un étage : ses bombsites, ou un message si l'étage (ou la map) n'en a pas. */
export function legendeEtage(map, etage) {
  const tous = map.sites ?? [];
  const sites = tous.filter(s => s.etage === etage.id).map(s => esc(s.nom));
  const msg = sites.length ? `Bombsite : ${sites.join(' · ')}`
    : tous.length ? 'Pas de bombsite à cet étage' : 'Bombsites non renseignés pour cette map';
  return `<strong>${esc(etage.label)}</strong> <span>${msg}</span>`;
}

function renderSites(map) {
  const sites = map.sites ?? [];
  if (!sites.length) return '';
  const label = id => (map.etages ?? []).find(e => e.id === id)?.label ?? id;
  return `<section class="bloc sites" aria-labelledby="h-sites"><h2 id="h-sites">Bombsites</h2>
    <ul class="site-list">${sites.map(s => `<li data-etage="${esc(s.etage)}"><span class="etage-ref">${esc(label(s.etage))}</span> <strong>${esc(s.nom)}</strong></li>`).join('')}</ul></section>`;
}

function renderEquilibre(eq) {
  if (!eq) return '';
  return `<div class="equilibre" aria-label="Équilibre des rounds">
    <p class="equilibre-chiffres num"><span data-camp="atk">ATK ${esc(eq.atk)}</span> <span class="sep">·</span> <span data-camp="def">DEF ${esc(eq.def)}</span></p>
    <p class="equilibre-src">${provenance(eq)}</p></div>`;
}

function renderCompos(map, operators) {
  const etageDe = site => {
    const s = (map.sites ?? []).find(x => x.nom === site);
    return s ? (map.etages ?? []).find(e => e.id === s.etage)?.label ?? s.etage : undefined;
  };
  return CAMP_ORDER.filter(c => (map.compos?.[c] ?? []).length).map(c => `
    <section class="bloc compos" data-camp="${c}" aria-labelledby="h-compos-${c}">
      <h2 id="h-compos-${c}">Compos ${c === 'def' ? 'défense' : 'attaque'}</h2>
      ${map.compos[c].map(co => renderCompo(co, c, operators, etageDe(co.site))).join('')}</section>`).join('');
}

function renderNotes(map) {
  const notes = map.notes ?? [];
  if (!notes.length) return '';
  return `<section class="bloc notes" aria-labelledby="h-notes"><h2 id="h-notes">Notes</h2>
    <ul>${notes.map(n => `<li>${esc(n.texte)} ${provenance(n)}</li>`).join('')}</ul></section>`;
}

/** Page d'une map : en-tête, bombsites, bans, compos défense puis attaque, notes, lien strats. */
export function renderMap(map, operators) {
  const body = [renderSites(map), renderBans(map, operators), renderCompos(map, operators), renderNotes(map)].join('');
  const strats = safeUrl(map.strats)
    ? `<p class="strats"><a href="${esc(map.strats)}" target="_blank" rel="noopener noreferrer">Strats du groupe sur strats.olycity.fr</a></p>` : '';
  return `<header class="map-tete"><div><p class="map-en">${esc(map.nomEn)}</p><h1>${esc(map.nom)}</h1></div>${renderEquilibre(map.equilibre)}</header>
    ${body.trim() ? body : '<p class="a-venir">Données à venir pour cette map</p>'}
    ${strats}`;
}
