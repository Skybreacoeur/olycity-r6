// Rendu HTML d'une page de map. Fonctions pures : données en entrée, chaîne en sortie.
import { escapeHtml as esc, safeUrl } from './html.mjs';
import { badge, opName } from './badge.mjs';

const CAMP_LABEL = { atk: 'Attaque', def: 'Défense' };
const CAMP_ORDER = ['def', 'atk'];

/** Chemin d'image local (assets/…) ou https, sinon chaîne vide. */
const localImg = v => safeUrl(v) || (typeof v === 'string' && /^assets\/[\w./-]+$/.test(v) && !v.includes('..') ? v : '');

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

/** Une composition façon écran de sélection : 5 badges, nom et poste dessous,
 *  remplaçants (« si banni ») en petits badges toujours visibles.
 *  `etage` (facultatif) : libellé de l'étage du bombsite, affiché comme sur le plan.
 *  `opts.hidden` : compo rendue masquée (une seule compo visible à la fois sur la page). */
export function renderCompo(compo, camp, operators, etage, { hidden = false, site } = {}) {
  const agents = (compo.agents ?? []).map(a => {
    const nom = esc(opName(operators, a.id));
    const alts = (a.alt ?? []).map(id => `<span class="alt-op">${badge(operators, id, { size: 28, cls: 'badge-alt' })}<span class="alt-nom" aria-hidden="true">${esc(opName(operators, id))}</span></span>`);
    return `<li class="agent">${badge(operators, a.id, { size: 96, cls: 'badge-agent' })}
      <span class="agent-body"><strong class="agent-nom" aria-hidden="true">${nom}</strong>
      <span class="agent-poste">${esc(a.poste)}</span></span>
      ${alts.length ? `<span class="agent-alt"><span class="alt-label">Si banni</span> ${alts.join(' ')}</span>` : ''}</li>`;
  }).join('');
  return `<article class="compo" data-camp="${esc(camp)}"${site !== undefined ? ` data-site="${esc(site)}"` : ''}${hidden ? ' hidden' : ''}>
    <header class="compo-tete"><h3 class="compo-site"><span class="compo-camp">${CAMP_LABEL[camp] ?? esc(camp)}</span> <span class="compo-lieu">${etage ? `<span class="compo-etage">${esc(etage)}</span> ` : ''}${esc(compo.site)}</span></h3>${provenance(compo)}</header>
    <ol class="agents">${agents}</ol></article>`;
}

function renderBans(map, operators) {
  const bans = map.bans ?? {};
  const items = CAMP_ORDER.flatMap(c => (bans[c] ?? []).map(id => `<li class="ban" data-camp="${c}">
      <span class="ban-badge">${badge(operators, id, { size: 72, cls: 'badge-ban' })}</span>
      <span class="ban-texte"><strong class="ban-nom" aria-hidden="true">${esc(opName(operators, id))}</strong><span class="camp-label">${CAMP_LABEL[c]}</span></span></li>`));
  if (!items.length) return '';
  return `<section class="bloc bans" aria-labelledby="h-bans"><h2 id="h-bans">Bannis</h2>
    <ul class="bans-liste">${items.join('')}</ul>
    <div class="bans-pied"><p class="bans-regle">Un ban retire l'agent aux deux équipes : nos bans visent des agents absents de nos compos sur cette map.</p>
    <p class="bloc-prov">${provenance(bans)}</p></div></section>`;
}

/** Légende du plan pour un étage : ses bombsites, ou un message si l'étage (ou la map) n'en a pas. */
export function legendeEtage(map, etage) {
  const tous = map.sites ?? [];
  const sites = tous.filter(s => s.etage === etage.id).map(s => esc(s.nom));
  const msg = sites.length ? `Bombsite : ${sites.join(' · ')}`
    : tous.length ? 'Pas de bombsite à cet étage' : 'Bombsites non renseignés pour cette map';
  return `<strong>${esc(etage.label)}</strong> <span${sites.length ? ' class="legende-site"' : ''}>${msg}</span>`;
}

function renderEquilibre(eq) {
  if (!eq) return '';
  const atk = Number(eq.atk), def = Number(eq.def);
  const ok = Number.isFinite(atk) && Number.isFinite(def) && atk + def > 0;
  const part = ok ? Math.round((atk / (atk + def)) * 1000) / 10 : 50;
  return `<div class="equilibre" aria-label="Équilibre des rounds">
    <p class="equilibre-chiffres num"><span data-camp="atk">ATK ${esc(eq.atk)}</span> <span class="sep">·</span> <span data-camp="def">DEF ${esc(eq.def)}</span></p>
    ${ok ? `<span class="equilibre-barre" aria-hidden="true"><span class="eq-atk" style="width:${part}%"></span></span>` : ''}
    <p class="equilibre-src">${provenance(eq)}</p></div>`;
}

/** En-tête : visuel officiel de la map en grand, nom et équilibre posés dessus. */
function renderHero(map) {
  const src = localImg(map.visuel);
  return `<header class="map-tete map-hero${src ? '' : ' sans-visuel'}">
    ${src ? `<img class="hero-img" src="${esc(src)}" alt="Visuel officiel de ${esc(map.nom)} (Ubisoft)" width="1600" height="900" fetchpriority="high">` : ''}
    <div class="hero-texte"><a class="retour" href="index.html">Toutes les maps</a>
      <div class="hero-titre"><p class="map-en">${esc(map.nomEn)}</p><h1>${esc(map.nom)}</h1></div>
      ${renderEquilibre(map.equilibre)}</div></header>`;
}

/** Compos : onglets par bombsite + bascule Défense / Attaque ; une seule compo visible à la fois. */
function renderCompos(map, operators) {
  const etageDe = site => {
    const s = (map.sites ?? []).find(x => x.nom === site);
    return s ? (map.etages ?? []).find(e => e.id === s.etage)?.label ?? s.etage : undefined;
  };
  const camps = CAMP_ORDER.filter(c => (map.compos?.[c] ?? []).length);
  if (!camps.length) return '';
  const sites = [];
  for (const c of camps) for (const co of map.compos[c]) if (!sites.includes(co.site)) sites.push(co.site);
  const premierCamp = camps[0];
  const tabs = sites.map((s, i) => `<button type="button" role="tab" class="site-tab" id="site-tab-${i}" aria-controls="site-panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">
      ${etageDe(s) ? `<span class="site-etage">${esc(etageDe(s))}</span>` : ''}<span class="site-nom">${esc(s)}</span></button>`).join('');
  const panels = sites.map((s, i) => {
    const inner = CAMP_ORDER.map(c => {
      const co = (map.compos?.[c] ?? []).find(x => x.site === s);
      const visible = i === 0 && c === premierCamp;
      return co ? renderCompo(co, c, operators, etageDe(s), { hidden: !visible, site: i })
        : `<p class="compo-absente" data-camp="${c}"${visible ? '' : ' hidden'}>Pas de compo ${c === 'def' ? 'défense' : 'attaque'} pour ce bombsite.</p>`;
    }).join('');
    return `<div class="site-panel" role="tabpanel" id="site-panel-${i}" aria-labelledby="site-tab-${i}"${i === 0 ? '' : ' hidden'}>${inner}</div>`;
  }).join('');
  const bascule = camps.length > 1 ? `<div class="camp-bascule" role="group" aria-label="Camp">${CAMP_ORDER.map(c =>
    `<button type="button" class="camp-btn" data-camp="${c}" aria-pressed="${c === premierCamp}">${CAMP_LABEL[c]}</button>`).join('')}</div>` : '';
  return `<section class="bloc compos" aria-labelledby="h-compos">
    <div class="compos-barre"><h2 id="h-compos">Compos</h2>${bascule}</div>
    <div class="site-tabs" role="tablist" aria-label="Bombsite">${tabs}</div>
    ${panels}</section>`;
}

function renderNotes(map, ouvert = false) {
  const notes = map.notes ?? [];
  if (!notes.length) return '';
  return `<details class="notes"${ouvert ? ' open' : ''}><summary><h2 id="h-notes">Notes</h2> <span class="notes-n num">${notes.length}</span></summary>
    <ul>${notes.map(n => `<li>${esc(n.texte)} ${provenance(n)}</li>`).join('')}</ul></details>`;
}

/** Page d'une map : visuel + équilibre, (plan inséré par map-page), bans, compos, notes, lien strats. */
export function renderMap(map, operators) {
  const strats = safeUrl(map.strats)
    ? `<p class="strats"><a class="action" href="${esc(map.strats)}" target="_blank" rel="noopener noreferrer">Strats du groupe sur strats.olycity.fr</a></p>` : '';
  const body = [renderBans(map, operators), renderCompos(map, operators)].join('');
  return `${renderHero(map)}
    ${body.trim() ? body : '<p class="a-venir">Données à venir pour cette map</p>'}
    ${strats}${renderNotes(map, !body.trim())}`;
}
