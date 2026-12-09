// Rendu de l'outil Maps (index.html). Fonctions pures : données + état en entrée, chaîne HTML en sortie.
import { escapeHtml as esc, safeUrl } from './html.mjs';
import { badge, findOp, opName } from './badge.mjs';

const CAMP_LABEL = { atk: 'Attaque', def: 'Défense' };
const CAMP_ORDER = ['def', 'atk'];
/** Accueil du site de strats du groupe (repli quand la map n'a pas d'ancre). */
export const STRATS_HOME = 'https://strats.olycity.fr/';

/** Chemin d'image local (assets/…) ou https, sinon chaîne vide. */
const localImg = v => safeUrl(v) || (typeof v === 'string' && /^assets\/[\w./-]+$/.test(v) && !v.includes('..') ? v : '');
const slugSur = s => typeof s === 'string' && /^[\w-]+$/.test(s);

/** Lien strats de la map : son ancre sur strats.olycity.fr, sinon l'accueil du site. */
export const stratsUrl = map => safeUrl(map?.strats) || STRATS_HOME;

/** Provenance d'un chiffre ou d'un conseil : source + période liées, ou tag « Choix OLYCITY ». */
function provenance(obj, { olycity = true } = {}) {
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
  if (obj.origine === 'OLYCITY') { if (olycity) parts.push('<span class="tag-olycity">Choix OLYCITY</span>'); }
  else if (obj.origine && !obj.source) parts.push(`<span class="src">${esc(obj.origine)}</span>`);
  return parts.length ? `<span class="prov">${parts.join(' ')}</span>` : '';
}

/* ───────────── Sélecteur de maps ───────────── */

/** Rangée de vignettes : image + nom FR + pastille Pro ; la map active porte aria-current. */
export function renderMapPicker(maps, active) {
  const items = (maps ?? []).filter(m => slugSur(m.slug)).map(m => {
    const src = localImg(m.vignette ?? m.visuel);
    const on = m.slug === active;
    return `<li><a class="map-chip" href="index.html?m=${esc(m.slug)}" data-slug="${esc(m.slug)}"${on ? ' aria-current="true"' : ''}>
      ${src ? `<img class="map-chip-img" src="${esc(src)}" alt="" width="64" height="36" loading="lazy" decoding="async">` : '<span class="map-chip-img" aria-hidden="true"></span>'}
      <span class="map-chip-nom">${esc(m.nom)}</span>${m.pro ? '<span class="pill-pro" title="Map du circuit pro">Pro</span>' : ''}</a></li>`;
  }).join('');
  return `<nav class="map-picker" aria-label="Choisir la map"><ul class="map-picker-liste">${items}</ul></nav>`;
}

/* ───────────── Hero ───────────── */

/** Tags courts tirés des données : bombsites, pool pro, nouveauté de saison, compos à venir. */
export function heroTags(map, season) {
  const tags = [];
  const n = (map.sites ?? []).length;
  if (n) tags.push(`${n} bombsite${n > 1 ? 's' : ''}`);
  tags.push(map.pro ? 'Pool pro' : 'Hors pool pro');
  if ((season?.changements ?? []).some(c => c.id === map.slug)) tags.push(`Nouveauté ${season.saison}`);
  if (!CAMP_ORDER.some(c => (map.compos?.[c] ?? []).length)) tags.push('Compos à venir');
  return tags;
}

function renderStats(eq) {
  if (!eq) return '';
  return `<div class="hero-stats" aria-label="Équilibre des rounds">
    <div class="hero-stat-ligne">${['atk', 'def'].map(c => `<p class="hero-stat" data-camp="${c}"><span class="hero-stat-val num">${esc(eq[c])}</span><span class="hero-stat-lbl">${c.toUpperCase()}</span></p>`).join('')}</div>
    <p class="hero-stat-src">${provenance(eq)}</p></div>`;
}

/** Hero compact : visuel, nom, tags et chiffres clés (ATK / DEF sourcés). Pas de paragraphe. */
export function renderHero(map, season) {
  const src = localImg(map.visuel);
  return `<header class="map-hero${src ? '' : ' sans-visuel'}">
    ${src ? `<img class="hero-img" src="${esc(src)}" alt="Visuel officiel de ${esc(map.nom)} (Ubisoft)" width="1600" height="900" fetchpriority="high">` : ''}
    <div class="hero-contenu">
      <div class="hero-gauche"><p class="hero-sub">${esc(map.nomEn)}</p><h1 class="hero-titre">${esc(map.nom)}</h1>
        <ul class="hero-tags">${heroTags(map, season).map(t => `<li class="map-tag">${esc(t)}</li>`).join('')}</ul></div>
      ${renderStats(map.equilibre)}
    </div></header>`;
}

/* ───────────── Onglet Compos ───────────── */

/** Libellé de l'étage d'un bombsite (comme sur le plan), ou undefined. */
function etageDe(map, site) {
  const s = (map.sites ?? []).find(x => x.nom === site);
  return s ? (map.etages ?? []).find(e => e.id === s.etage)?.label ?? s.etage : undefined;
}

/** Les 5 picks d'une compo en grandes cartes d'agent : pastille de poste, badge, nom + rôle,
 *  remplaçants « Si banni » visibles dans la carte. */
export function renderCompo(compo, camp, operators, etage, { hidden = false, site } = {}) {
  const picks = (compo.agents ?? []).map(a => {
    const op = findOp(operators, a.id);
    const alts = (a.alt ?? []).map(id => `<li class="alt-op">${badge(operators, id, { size: 28, cls: 'badge-alt' })}<span class="alt-nom" aria-hidden="true">${esc(opName(operators, id))}</span></li>`);
    return `<li class="pick" data-camp="${esc(camp)}">
      <span class="pick-poste">${esc(a.poste)}</span>
      <span class="pick-portrait">${badge(operators, a.id, { size: 112, cls: 'badge-agent' })}</span>
      <span class="pick-pied"><strong class="pick-nom" aria-hidden="true">${esc(opName(operators, a.id))}</strong>${op?.role ? `<span class="pick-role">${esc(op.role)}</span>` : ''}</span>
      ${alts.length ? `<div class="pick-alt"><span class="alt-label">Si banni</span><ul class="alt-liste">${alts.join('')}</ul></div>` : ''}</li>`;
  }).join('');
  const prov = provenance(compo, { olycity: false });
  return `<article class="compo" data-camp="${esc(camp)}"${site !== undefined ? ` data-site="${esc(site)}"` : ''}${hidden ? ' hidden' : ''}>
    <p class="compo-titre"><span class="compo-camp">${CAMP_LABEL[camp] ?? esc(camp)}</span> <span class="compo-lieu">${etage ? `<span class="compo-etage">${esc(etage)}</span> ` : ''}${esc(compo.site)}</span>${prov ? ` ${prov}` : ''}</p>
    <ol class="picks">${picks}</ol></article>`;
}

const ADVERSE = { def: 'atk', atk: 'def' };
const NB_BANS = 3;

/**
 * Bloc BANS pour le camp qu'on joue (Siege X, classé) : chaque équipe bannit un agent
 * du camp adverse à chaque round, simultanément ; les bans s'additionnent jusqu'au
 * changement de côté puis repartent de zéro. Donc en défense on bannit des attaquants,
 * en attaque des défenseurs. Un ban ne vise que l'équipe adverse : il peut viser un agent
 * de nos propres compos. Ordre : la liste de la map (jusqu'à 3, affichée telle quelle,
 * étiquetée « Choix OLYCITY ») ; s'il en manque, complément par les plus bannis (taux
 * Ubisoft). En face, ils bannissent nos agents : on rappelle les plus visés.
 */
function renderBanBloc(map, operators, season, camp, { hidden = false } = {}) {
  const cible = ADVERSE[camp];
  const choix = [...new Set((map.bans?.[cible] ?? []).filter(Boolean))].slice(0, NB_BANS);
  if (!choix.length) return '';
  const olycity = map.bans?.origine === 'OLYCITY';
  const taux = season?.bans?.[cible]?.taux ?? [];
  const complement = taux.filter(t => !choix.includes(t.id)).slice(0, NB_BANS - choix.length);
  const liste = [...choix.map(id => ({ id, olycity })), ...complement.map(t => ({ id: t.id, pct: t.pct }))];
  const items = liste.map((b, i) => `<li class="ban" data-camp="${cible}">
      <span class="ban-rang num" aria-hidden="true">${i + 1}</span>
      <span class="ban-badge">${badge(operators, b.id, { size: 56, cls: 'badge-ban' })}</span>
      <span class="ban-texte"><strong class="ban-nom" aria-hidden="true">${esc(opName(operators, b.id))}</strong><span class="ban-info">${b.olycity ? '<span class="tag-olycity">Choix OLYCITY</span>' : typeof b.pct === 'number' ? `<span class="num">${esc(b.pct)} %</span> des parties` : ''}</span></span></li>`);
  const visesChez = (season?.bans?.[camp]?.taux ?? []).slice(0, 2);
  const vises = visesChez.map(t => `${esc(opName(operators, t.id))} (<span class="num">${esc(t.pct)} %</span>)`).join(' et ');
  // Sources des chiffres affichés (une seule fois par url) : bans de la map s'ils sont sourcés,
  // taux du camp adverse si le complément en affiche, taux de notre camp pour « les plus visés ».
  const sources = [];
  const vus = new Set();
  const ajoute = obj => { if (obj?.source && !vus.has(obj.url ?? obj.source)) { vus.add(obj.url ?? obj.source); sources.push(provenance(obj, { olycity: false })); } };
  ajoute(map.bans);
  if (complement.length) ajoute(season.bans[cible]);
  if (visesChez.length) ajoute(season.bans[camp]);
  const nous = camp === 'def' ? 'En défense, on bannit un attaquant' : 'En attaque, on bannit un défenseur';
  return `<div class="ban-bloc" data-camp="${camp}"${hidden ? ' hidden' : ''}>
    <h3 class="comp-label">Nos bans <small>1 par round</small></h3>
    <ol class="bans-liste" aria-label="Ordre de ban conseillé en ${CAMP_LABEL[camp].toLowerCase()}">${items.join('')}</ol>
    <p class="bans-regle">${nous} à chaque round, dans cet ordre ; les bans s'ajoutent jusqu'au changement de côté, puis tout repart à zéro. Un ban ne vise que l'équipe adverse.${vises ? ` En face, ils bannissent nos ${camp === 'def' ? 'défenseurs' : 'attaquants'} : les plus visés sont ${vises}, garde leurs remplaçants en tête.` : ''}${sources.length ? ` ${sources.join(' ')}` : ''}</p></div>`;
}

/** Bloc BANS de la carte : un bloc par camp joué (seul celui du camp actif est visible). */
function renderBans(map, operators, season, actif) {
  const blocs = CAMP_ORDER.map(c => renderBanBloc(map, operators, season, c, { hidden: c !== actif })).filter(Boolean);
  return blocs.length ? `<div class="comp-bans">${blocs.join('')}</div>` : '';
}

/** Onglet Compos : variantes Défense / Attaque, bombsites, carte BANS + PICKS (une compo visible), notes. */
export function renderCompos(map, operators, { camp, site = 0, season } = {}) {
  const lienStrats = `<a class="action-lien" href="${esc(stratsUrl(map))}" target="_blank" rel="noopener noreferrer">Ouvrir les strats ↗</a>`;
  const camps = CAMP_ORDER.filter(c => (map.compos?.[c] ?? []).length);
  const notesOuvertes = !camps.length;
  if (!camps.length && !CAMP_ORDER.some(c => (map.bans?.[c] ?? []).length)) {
    return `<p class="a-venir">Pas encore de compo OLYCITY pour cette map. Les notes et les strats du groupe restent disponibles.${lienStrats}</p>${renderNotes(map, notesOuvertes)}`;
  }
  const actif = camps.includes(camp) ? camp : camps[0];
  const bans = renderBans(map, operators, season, actif ?? (CAMP_ORDER.includes(camp) ? camp : 'def'));
  const sites = [];
  for (const c of camps) for (const co of map.compos[c]) if (!sites.includes(co.site)) sites.push(co.site);
  const siteActif = Number.isInteger(site) && site >= 0 && site < sites.length ? site : 0;

  const variantes = camps.length > 1 ? `<div class="variantes" role="group" aria-label="Camp">${camps.map(c =>
    `<button type="button" class="variante" data-camp="${c}" aria-pressed="${c === actif}">${CAMP_LABEL[c]}</button>`).join('')}</div>` : '';
  const tabs = sites.map((s, i) => {
    const et = etageDe(map, s);
    return `<button type="button" role="tab" class="site-tab" id="site-tab-${i}" aria-controls="site-panel-${i}" aria-selected="${i === siteActif}" tabindex="${i === siteActif ? 0 : -1}">${et ? `<span class="site-etage">${esc(et)}</span>` : ''}<span class="site-nom">${esc(s)}</span></button>`;
  }).join('');
  const panels = sites.map((s, i) => {
    const inner = CAMP_ORDER.filter(c => camps.includes(c)).map(c => {
      const co = (map.compos?.[c] ?? []).find(x => x.site === s);
      // Le panneau du bombsite gère la visibilité par site ; ici, seul le camp compte.
      const visible = c === actif;
      return co ? renderCompo(co, c, operators, etageDe(map, s), { hidden: !visible, site: i })
        : `<p class="compo-absente" data-camp="${c}"${visible ? '' : ' hidden'}>Pas de compo ${c === 'def' ? 'défense' : 'attaque'} pour ce bombsite.</p>`;
    }).join('');
    return `<div class="site-panel" role="tabpanel" id="site-panel-${i}" aria-labelledby="site-tab-${i}"${i === siteActif ? '' : ' hidden'}>${inner}</div>`;
  }).join('');
  const olycity = map.bans?.origine === 'OLYCITY' || camps.some(c => map.compos[c].some(co => co.origine === 'OLYCITY'));

  return `<div class="compos-controles" data-camp="${actif ?? ''}">${variantes}
      ${sites.length ? `<div class="site-tabs" role="tablist" aria-label="Bombsite">${tabs}</div>` : ''}</div>
    <section class="comp-card" aria-labelledby="h-compo" data-camp="${actif ?? ''}">
      <header class="comp-header">${olycity ? '<span class="comp-tier tag-olycity">Choix OLYCITY</span>' : ''}<h2 class="comp-name" id="h-compo">Ranked · recommandée</h2></header>
      ${bans}
      ${sites.length ? `<div class="comp-picks"><h3 class="comp-label">Picks</h3>${panels}</div>`
        : '<p class="a-venir">Pas encore de compo OLYCITY pour cette map.</p>'}
    </section>
    ${renderNotes(map, notesOuvertes)}`;
}

function renderNotes(map, ouvert = false) {
  const notes = map.notes ?? [];
  if (!notes.length) return '';
  return `<details class="notes"${ouvert ? ' open' : ''}><summary><span class="notes-titre">Notes de la map</span> <span class="notes-n num">${notes.length}</span></summary>
    <ul>${notes.map(n => `<li>${esc(n.texte)} ${provenance(n)}</li>`).join('')}</ul></details>`;
}

/* ───────────── Onglet Plan ───────────── */

/** Légende du plan pour un étage : ses bombsites, ou un message si l'étage (ou la map) n'en a pas. */
export function legendeEtage(map, etage) {
  const tous = map.sites ?? [];
  const sites = tous.filter(s => s.etage === etage.id).map(s => esc(s.nom));
  const msg = sites.length ? `Bombsite : ${sites.join(' · ')}`
    : tous.length ? 'Pas de bombsite à cet étage' : 'Bombsites non renseignés pour cette map';
  return `<strong>${esc(etage.label)}</strong> <span${sites.length ? ' class="legende-site"' : ''}>${msg}</span>`;
}

/** Étage affiché d'abord : le premier qui porte un bombsite, sinon le RDC, sinon le premier. */
export function etageInitial(map) {
  const etages = (map.etages ?? []).filter(e => e.image);
  const i = etages.findIndex(e => (map.sites ?? []).some(s => s.etage === e.id));
  return i >= 0 ? i : Math.max(0, etages.findIndex(e => e.id === 'rdc'));
}

/** Onglet Plan : étages en onglets, un plan par étage (chargé à l'affichage), bombsites listés. */
export function renderPlan(map, { etage } = {}) {
  const etages = (map.etages ?? []).filter(e => localImg(e.image));
  if (!etages.length) return '<p class="a-venir">Plan non disponible pour cette map.</p>';
  const actif = Number.isInteger(etage) && etage >= 0 && etage < etages.length ? etage : etageInitial(map);
  const nSites = id => (map.sites ?? []).filter(s => s.etage === id).length;
  const tabs = etages.map((e, i) => `<button type="button" role="tab" class="etage-btn${nSites(e.id) ? ' a-site' : ''}" id="etage-${i}" aria-controls="etage-panel-${i}" aria-selected="${i === actif}" tabindex="${i === actif ? 0 : -1}"><span class="etage-nom">${esc(e.label)}</span>${nSites(e.id) ? `<span class="etage-n">${nSites(e.id) > 1 ? `${nSites(e.id)} sites` : 'Site'}</span>` : ''}</button>`).join('');
  const panels = etages.map((e, i) => `<figure class="plan-vue" role="tabpanel" id="etage-panel-${i}" aria-labelledby="etage-${i}"${i === actif ? '' : ' hidden'}>
      <img class="plan-img" src="${esc(localImg(e.image))}" alt="Plan officiel Ubisoft : ${esc(e.label)}" width="1200" height="900"${i === actif ? '' : ' loading="lazy"'} decoding="async">
      <figcaption class="plan-legende">${legendeEtage(map, e)}</figcaption></figure>`).join('');
  const sites = (map.sites ?? []).map(s => {
    const i = etages.findIndex(e => e.id === s.etage);
    if (i < 0) return '';
    return `<li><button type="button" class="plan-site" data-etage="${i}"><span class="site-etage">${esc(etages[i].label)}</span><span class="site-nom">${esc(s.nom)}</span></button></li>`;
  }).join('');
  return `<div class="plan">
    <div class="etages" role="tablist" aria-label="Étages">${tabs}</div>
    <div class="plan-grille"><div class="plan-cadre">${panels}</div>
      <aside class="plan-sites" aria-labelledby="h-sites"><h3 class="comp-label" id="h-sites">Bombsites</h3>
        ${sites ? `<ul>${sites}</ul>` : '<p class="a-venir">Bombsites non renseignés pour cette map.</p>'}</aside></div></div>`;
}

/* ───────────── Outil complet ───────────── */

/** Outil d'une map : hero, onglets Compos | Plan | Strats ↗ (lien externe), panneau actif.
 *  `state` : { vue: 'compos' | 'plan', camp: 'def' | 'atk', site, etage }. */
export function renderMapTool(map, operators, { season, vue = 'compos', camp = 'def', site = 0, etage } = {}) {
  const v = vue === 'plan' ? 'plan' : 'compos';
  const strats = stratsUrl(map);
  const vues = [['compos', 'Compos'], ['plan', 'Plan']].map(([id, label]) =>
    `<button type="button" role="tab" class="vue-tab" id="vue-${id}" aria-controls="panel-${id}" aria-selected="${id === v}" tabindex="${id === v ? 0 : -1}">${label}</button>`).join('');
  const titreStrats = strats === STRATS_HOME ? 'Strats du groupe' : `Strats de ${map.nom}`;
  return `${renderHero(map, season)}
    <div class="vue-barre">
      <div class="vue-tabs" role="tablist" aria-label="Vue">${vues}</div>
      <a class="vue-tab vue-strats" href="${esc(strats)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(titreStrats)} sur strats.olycity.fr (nouvel onglet, Discord OLYCITY)">Strats <span aria-hidden="true">↗</span><small>Discord OLYCITY</small></a>
    </div>
    <div class="vue-panel" role="tabpanel" id="panel-compos" aria-labelledby="vue-compos"${v === 'compos' ? '' : ' hidden'}>${renderCompos(map, operators, { camp, site, season })}</div>
    <div class="vue-panel" role="tabpanel" id="panel-plan" aria-labelledby="vue-plan"${v === 'plan' ? '' : ' hidden'}>${renderPlan(map, { etage })}</div>`;
}

/** Map à afficher : ?m= valide, sinon dernière map retenue, sinon Banque, sinon la première. */
export function choisirMap(maps, demande, memoire) {
  const ok = s => (maps ?? []).some(m => m.slug === s);
  if (ok(demande)) return { slug: demande, inconnue: false };
  const repli = ok(memoire) ? memoire : ok('bank') ? 'bank' : maps?.[0]?.slug;
  return { slug: repli, inconnue: Boolean(demande) };
}
