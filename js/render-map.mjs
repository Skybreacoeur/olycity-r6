// Rendu de l'outil Maps (index.html). Fonctions pures : données + état en entrée, chaîne HTML en sortie.
import { escapeHtml as esc, safeUrl } from './html.mjs';
import { badge, findOp, opName } from './badge.mjs';
import { repartir, nomRank, palierRank, divisionRank } from './equipe.mjs';
import { bilan, bilanSites } from './journal.mjs';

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
      <span class="map-chip-nom">${esc(m.nom)}</span></a></li>`;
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
    <div class="hero-stat-ligne"${Number.isFinite(Number(eq.atk)) ? ` style="--atk-pct:${Math.min(100, Math.max(0, Number(eq.atk)))}"` : ''}>${['atk', 'def'].map(c => `<p class="hero-stat" data-camp="${c}"><span class="hero-stat-val num">${esc(eq[c])}</span><span class="hero-stat-lbl">${c.toUpperCase()}</span></p>`).join('')}</div>
    <p class="hero-stat-src">${provenance(eq)}</p></div>`;
}

/** Hero compact : visuel, nom, tags et chiffres clés (ATK / DEF sourcés). Pas de paragraphe. */
export function renderHero(map, season) {
  const src = localImg(map.visuel);
  return `<header class="map-hero${src ? '' : ' sans-visuel'}">
    ${src ? `<img class="hero-img" src="${esc(src)}" alt="Visuel officiel de ${esc(map.nom)} (Ubisoft)" width="1600" height="900" fetchpriority="high">` : ''}
    <div class="hero-contenu">
      <div class="hero-gauche"><h1 class="hero-titre">${esc(map.nom)}</h1></div>
      ${renderStats(map.equilibre)}
    </div></header>`;
}

/* ───────────── Onglet Compos ───────────── */

/** Libellé de l'étage d'un bombsite (comme sur le plan), ou undefined. */
function etageDe(map, site) {
  const s = (map.sites ?? []).find(x => x.nom === site);
  return s ? (map.etages ?? []).find(e => e.id === s.etage)?.label ?? s.etage : undefined;
}

/** Tailles de groupe proposées : duo (défaut), trio, 5-stack. */
export const STACKS = [2, 3, 5];
export const STACK_DEFAUT = 2;
/** Taille de groupe valide (2, 3 ou 5), sinon le défaut. */
export const stackValide = v => (STACKS.includes(Number(v)) ? Number(v) : STACK_DEFAUT);

/** Carte d'un pick : pastille de poste, badge, nom + rôle, remplaçants « Si banni ». */
function renderPick(a, camp, operators, rang, joueur) {
  if (!a.id) {
    const ancien = esc(opName(operators, a.remplace));
    return `<li class="pick pick-vide" data-camp="${esc(camp)}">
      <span class="pick-poste">${rang ? `<span class="pick-rang num">${rang}</span> ` : ''}${esc(a.poste)}</span>
      <span class="pick-pied"><strong class="pick-nom">Plus de remplaçant</strong><span class="pick-role">${ancien} et ses remplaçants sont bannis</span></span></li>`;
  }
  const op = findOp(operators, a.id);
  const nom = esc(opName(operators, a.id));
  const alts = (a.alt ?? []).map(id => `<li class="alt-op">${badge(operators, id, { size: 28, cls: 'badge-alt' })}<span class="alt-nom" aria-hidden="true">${esc(opName(operators, id))}</span></li>`);
  return `<li class="pick" data-camp="${esc(camp)}">
      <span class="pick-poste">${rang ? `<span class="pick-rang num">${rang}</span> ` : ''}${esc(a.poste)}</span>
      <button type="button" class="pick-portrait pick-ban" data-ban="${esc(a.id)}" aria-pressed="false" aria-label="Marquer ${nom} comme banni" title="Banni ? Touchez pour le remplacer">${badge(operators, a.id, { size: 112, cls: 'badge-agent' })}<span class="pick-ban-indice" aria-hidden="true">Banni ?</span></button>
      <span class="pick-pied"><strong class="pick-nom" aria-hidden="true">${nom}</strong>${a.remplace ? `<span class="pick-remplace">À la place de ${esc(opName(operators, a.remplace))}</span>` : op?.role ? `<span class="pick-role">${esc(op.role)}</span>` : ''}${joueur ? renderQui(joueur, a.id) : ''}</span>
      ${alts.length ? `<div class="pick-alt"><span class="alt-label">Si banni</span><ul class="alt-liste">${alts.join('')}</ul></div>` : ''}</li>`;
}

/** « Joué par » : alias, rounds et K/D du joueur le plus à l'aise sur l'agent (stats Arenyze). */
function renderQui(joueur, id) {
  const s = joueur.ops?.[id];
  if (!s) return '';
  const kd = typeof s.kd === 'number' ? ` · K/D ${String(s.kd).replace('.', ',')}` : '';
  return `<span class="pick-qui"><span class="pick-qui-nom">${esc(joueur.alias)}</span> <span class="num">${esc(s.rounds)}</span> rounds${esc(kd)}</span>`;
}

/** Ordre de pick valide (permutation des titulaires), sinon null. */
function ordreValide(compo) {
  const ids = (compo.agents ?? []).map(a => a.id);
  const p = compo.priorite;
  return Array.isArray(p) && p.length === ids.length && new Set(p).size === p.length && p.every(id => ids.includes(id)) ? p : null;
}

/** Agents bannis valides (ids uniques, format slug), dans l'ordre reçu. */
export const bannisValides = v => [...new Set((Array.isArray(v) ? v : []).filter(id => typeof id === 'string' && /^[a-z0-9]+$/.test(id)))];

/**
 * Titulaires réellement jouables quand l'adversaire a banni certains agents.
 * Dans l'ordre de priorité (la compo complète sinon), un titulaire banni est remplacé par
 * son premier remplaçant ni banni ni déjà pris : le pick garde son rang et son poste.
 * Renvoie un objet par titulaire : { id, poste, alt, remplace? } ; id null si aucun remplaçant.
 */
export function compoEffective(compo, bannis = []) {
  const ban = new Set(bannisValides(bannis));
  const agents = compo?.agents ?? [];
  const ordre = ordreValide(compo) ?? agents.map(a => a.id);
  const pris = new Set(agents.map(a => a.id).filter(id => !ban.has(id)));
  const out = new Map();
  for (const id of ordre) {
    const a = agents.find(x => x.id === id);
    const libres = (a.alt ?? []).filter(x => !ban.has(x) && !pris.has(x));
    if (!ban.has(id)) { out.set(id, { id, poste: a.poste, alt: libres }); continue; }
    const rempl = libres[0] ?? null;
    if (rempl) pris.add(rempl);
    out.set(id, { id: rempl, poste: a.poste, alt: libres.slice(1), remplace: id });
  }
  return out;
}

/** Vrai si la phrase nomme l'agent (nom complet, ou dernier mot d'un nom composé : « Snake »). */
export function nommeAgent(texte, nom) {
  if (typeof texte !== 'string' || typeof nom !== 'string' || !nom) return false;
  const formes = [nom, ...(nom.includes(' ') ? [nom.split(' ').pop()] : [])];
  const echap = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return formes.some(x => new RegExp(`(^|[^\\p{L}])${echap(x)}(?![\\p{L}])`, 'iu').test(texte));
}

/* ── Repères : où est un endroit cité dans « Le round » ──
   map.reperes = { source, lien, lieux: [{ motif, etage?, label? }], puis l'un ou l'autre :
   - etages: { idEtage: url d'un plan annoté (affiché depuis sa source) } (Banque) ;
   - pieces: true : noms et positions des pièces sur NOS plans, dans data/pieces.json
     ({ slug: { cadre: [x0, y0, x1, y1] en %, etages: { idEtage: [[nom, x %, y %], …] } } }), chargé à l'ouverture.
   Les noms des conseils deviennent des boutons qui ouvrent le plan, pièce mise en évidence. */

/** Repères valides de la map (urls https seulement, lieux situables), sinon null. */
export function reperesValides(map) {
  const r = map?.reperes;
  if (!r || typeof r !== 'object') return null;
  const etages = Object.fromEntries(Object.entries(r.etages ?? {}).filter(([id, u]) => safeUrl(u) && (map.etages ?? []).some(e => e.id === id)));
  const pieces = r.pieces === true;
  if (!Object.keys(etages).length && !pieces) return null;
  const lieux = (Array.isArray(r.lieux) ? r.lieux : []).filter(l => filledTxt(l?.motif) && (etages[l.etage] || (pieces && filledTxt(l.label))));
  return { source: filledTxt(r.source) ? r.source : '', lien: safeUrl(r.lien), etages, pieces, lieux };
}

/** Texte d'un conseil, échappé, où chaque endroit connu devient un bouton (motif le plus long d'abord).
 *  Sensible à la casse : les callouts s'écrivent avec une majuscule (« Train » oui, « en train de » non). */
export function marquerLieux(texte, lieux = []) {
  if (!lieux.length) return esc(texte);
  const echap = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ordre = lieux.map((l, i) => ({ ...l, i })).sort((a, b) => b.motif.length - a.motif.length);
  const re = new RegExp(`(^|[^\\p{L}])(${ordre.map(l => echap(l.motif)).join('|')})(?![\\p{L}])`, 'gu');
  let out = '', fin = 0;
  const vus = new Set(); // une seule fois par phrase : le reste reste du texte
  for (const m of texte.matchAll(re)) {
    const debut = m.index + m[1].length;
    const l = ordre.find(x => x.motif === m[2]);
    if (vus.has(l.i)) continue;
    vus.add(l.i);
    out += esc(texte.slice(fin, debut)) + `<button type="button" class="lieu" data-lieu="${l.i}">${esc(m[2])}</button>`;
    fin = debut + m[2].length;
  }
  return out + esc(texte.slice(fin));
}

/** Pièces valides d'un étage : [[nom, x, y]] avec x, y en % du plan. */
const piecesEtage = (donnees, id) => (Array.isArray(donnees?.etages?.[id]) ? donnees.etages[id] : [])
  .filter(p => Array.isArray(p) && filledTxt(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]));

/** Contenu de la fenêtre « Où c'est ? ».
 *  { etage, lieu, choix, pieces } : étage voulu (onglet cliqué si choix, sinon préférence), index du lieu,
 *  données de data/pieces.json pour cette map. */
export function renderReperes(map, { etage, lieu, choix = false, pieces = null } = {}) {
  const r = reperesValides(map);
  if (!r) return '';
  const l = Number.isInteger(lieu) ? r.lieux[lieu] ?? null : null;
  const externe = id => Boolean(r.etages[id]);
  const surPlan = id => r.pieces && piecesEtage(pieces, id).length > 0;
  const ids = (map.etages ?? []).filter(e => externe(e.id) || surPlan(e.id));
  if (!ids.length) return '';
  const a = id => ids.some(e => e.id === id);
  const avecCible = l?.label ? ids.filter(e => !externe(e.id) && piecesEtage(pieces, e.id).some(p => p[0] === l.label)).map(e => e.id) : [];
  const actif = choix && a(etage) ? etage
    : externe(l?.etage) ? l.etage
      : avecCible.length ? (avecCible.includes(etage) ? etage : avecCible[0])
        : a(etage) ? etage : ids[0].id;
  const label = id => (map.etages ?? []).find(e => e.id === id)?.label ?? id;
  const onglets = ids.map(e => `<button type="button" class="reperes-etage" data-etage="${esc(e.id)}" aria-pressed="${e.id === actif}">${esc(e.label)}</button>`).join('');
  const lien = r.lien ? `<a href="${esc(r.lien)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source);
  let cherche, fig, credit;
  if (externe(actif)) {
    cherche = l ? (l.label ? `<p class="reperes-cherche">Sur le plan : <strong>${esc(l.label)}</strong> (noms en anglais)</p>` : `<p class="reperes-cherche">${esc(label(l.etage))} : pas de nom pour cet endroit sur ce plan.</p>`) : '<p class="reperes-cherche">Noms des pièces en anglais.</p>';
    fig = `<figure class="reperes-fig"><img class="reperes-img" src="${esc(r.etages[actif])}" alt="Plan annoté de ${esc(map.nom)}, ${esc(label(actif))}, avec le nom des pièces" width="1920" height="1080" decoding="async"></figure>`;
    credit = r.source ? `<p class="reperes-credit">Plan annoté : ${lien}</p>` : '';
  } else {
    const liste = piecesEtage(pieces, actif);
    const cible = l?.label && liste.some(p => p[0] === l.label) ? l.label : '';
    cherche = l?.label
      ? (cible ? `<p class="reperes-cherche">Sur le plan : <strong>${esc(cible)}</strong> (noms en anglais)</p>` : `<p class="reperes-cherche"><strong>${esc(l.label)}</strong> n'est pas à cet étage.</p>`)
      : '<p class="reperes-cherche">Noms des pièces en anglais.</p>';
    const c = Array.isArray(pieces?.cadre) && pieces.cadre.length === 4 && pieces.cadre.every(Number.isFinite) ? pieces.cadre : [0, 0, 100, 100];
    const w = Math.max(c[2] - c[0], 1), h = Math.max(c[3] - c[1], 1), pct = x => `${+x.toFixed(3)}%`;
    const img = (map.etages ?? []).find(e => e.id === actif)?.image ?? '';
    const etiquettes = liste.map(([n, x, y]) => `<span class="piece${n === cible ? ' piece-cible' : ''}" style="left:${x}%;top:${y}%">${esc(n)}</span>`).join('');
    fig = `<figure class="reperes-fig reperes-fig-plan${cible ? ' a-cible' : ''}"><div class="reperes-zone" style="aspect-ratio:${+(w * 16 / (h * 9)).toFixed(4)}">`
      + `<div class="reperes-cadre" style="width:${pct(10000 / w)};left:${pct(-c[0] * 100 / w)};top:${pct(-c[1] * 100 / h)}">`
      + `<img class="reperes-plan-img" src="${esc(img)}" alt="Plan de ${esc(map.nom)}, ${esc(label(actif))}, avec le nom des pièces" width="1600" height="900" decoding="async">${etiquettes}</div></div></figure>`;
    credit = `<p class="reperes-credit">Plan : Ubisoft.${r.source ? ` Noms et positions des pièces : ${lien}.` : ''}</p>`;
  }
  return `<div class="reperes-tete"><h2 class="reperes-titre" id="reperes-titre">${l ? esc(l.motif) : 'Où c\'est ?'}</h2><button type="button" class="reperes-fermer" data-fermer aria-label="Fermer">×</button></div>
    <div class="reperes-etages" role="group" aria-label="Étage">${onglets}</div>${cherche}
    ${fig}
    <div class="reperes-pied">${credit}<button type="button" class="reperes-plan" data-etage="${esc(actif)}">Ouvrir l'onglet Plan</button></div>`;
}

/** Une compo. À 5 : les 5 picks. À 2 ou 3 (on ne choisit pas pour les randoms) : nos N picks
 *  dans l'ordre de `priorite`, puis les autres titulaires en petit. Sous les picks, « Le round » :
 *  liste cumulée des conseils remplis jusqu'à la taille affichée (2 ; 2+3 ; 2+3+5). */
export function renderCompo(compo, camp, operators, etage, { hidden = false, site, stack = 5, bannis = [], joueurs = [], lieux = null, etageId = '', resultats = null } = {}) {
  const ordre = ordreValide(compo);
  const n = stack === 2 || stack === 3 ? stack : 5;
  const reduit = n < 5 && ordre;
  const eff = compoEffective(compo, bannis);
  const par = id => eff.get(id);
  const nos = reduit ? ordre.slice(0, n).map(par) : (compo.agents ?? []).map(a => par(a.id));
  // Qui joue quoi parmi les joueurs présents (aisance totale maximale, un agent chacun).
  const qui = joueurs.length ? repartir(nos.map(a => a?.id), joueurs) : {};
  const picks = nos.map((a, i) => renderPick(a, camp, operators, reduit ? i + 1 : 0, qui[a?.id])).join('');
  let suite = '';
  if (reduit) {
    const reste = ordre.slice(n).map(par).filter(e => e.id).map(e => `<li class="reste-op"><button type="button" class="reste-ban" data-ban="${esc(e.id)}" aria-pressed="false" aria-label="Marquer ${esc(opName(operators, e.id))} comme banni">${badge(operators, e.id, { size: 32, cls: 'badge-reste' })}<span aria-hidden="true">${esc(opName(operators, e.id))}</span></button></li>`).join('');
    suite = `<div class="reste"><span class="reste-label">Les randoms complètent</span><ul class="reste-liste">${reste}</ul></div>`;
  }
  // Mute ne bloque pas la SELMA d'Ace (Designer's Notes Y10S4) : si on le joue, Ace doit être banni.
  let notes = '';
  if (camp === 'def' && nos.some(a => a?.id === 'mute')) {
    const relais = ['bandit', 'kaid'].filter(id => !bannisValides(bannis).includes(id)).map(id => opName(operators, id));
    const sinon = relais.length ? ` Sinon, ${relais.join(' ou ')}.` : '';
    notes += `<p class="conseil conseil-mute"><strong class="conseil-label">Mute</strong> Il ne bloque pas Ace : bannissez Ace au 1er round, le ban tient jusqu'au changement de côté.${esc(sinon)}</p>`;
  }
  // Une phrase qui nomme un agent banni ne s'applique plus : on la retire (rien n'est réécrit).
  const absents = [...eff.values()].filter(e => e.remplace).map(e => opName(operators, e.remplace));
  const lignes = conseilsCumules(compo.conseils, reduit ? n : 5).filter(l => !absents.some(nom => nommeAgent(l, nom)));
  const ouCest = lieux ? `<button type="button" class="ou-cest" data-etage="${esc(etageId)}">Où c'est ?</button>` : '';
  if (lignes.length) notes += `<div class="conseil"><strong class="conseil-label">Le round</strong>${ouCest}<ul class="conseil-liste">${lignes.map(l => `<li>${marquerLieux(l, lieux ?? [])}</li>`).join('')}</ul></div>`;
  if (notes) suite += `<div class="conseils">${notes}</div>`;
  suite += renderResultats(resultats, camp);
  const prov = provenance(compo, { olycity: false });
  return `<article class="compo" data-camp="${esc(camp)}" data-stack="${reduit ? n : 5}"${site !== undefined ? ` data-site="${esc(site)}"` : ''}${hidden ? ' hidden' : ''}>
    <p class="compo-titre sr-only"><span class="compo-camp">${CAMP_LABEL[camp] ?? esc(camp)}</span> <span class="compo-lieu">${etage ? `<span class="compo-etage">${esc(etage)}</span> ` : ''}${esc(compo.site)}</span>${prov ? ` ${prov}` : ''}</p>
    <ol class="picks${reduit ? ` picks-${n}` : ''}"${reduit ? ` aria-label="Nos ${n} picks, du plus important au moins important"` : ''}>${picks}</ol>${suite}</article>`;
}

const rounds = n => `${n} round${n > 1 ? 's' : ''}`;

/** « Chez nous » : rounds gagnés sur ce bombsite dans ce camp, puis sur toute la map (journal des replays). */
export function renderResultats(res, camp) {
  if (!res?.map?.n) return '';
  const { site: s, map: m } = res;
  const cote = camp === 'def' ? 'en défense' : 'en attaque';
  const ici = s.n ? `<strong class="num">${s.g} gagné${s.g > 1 ? 's' : ''} sur ${rounds(s.n)}</strong> sur ce bombsite ${cote}` : `Aucun round joué sur ce bombsite ${cote}`;
  const depuis = m.depuis ? ` depuis le ${new Date(m.depuis).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace(/\.$/, '')}` : '';
  return `<p class="resultats" data-camp="${esc(camp)}"><span class="resultats-label">Chez nous</span> ${ici}. Sur la map : ${m.g} sur ${rounds(m.n)}${depuis}.</p>`;
}

const filledTxt = v => typeof v === 'string' && v.trim() !== '';

/** Lignes « Le round » cumulées : la ligne 3 complète la 2 (3e agent), la 5 ajoute les 4e et 5e.
 *  À N joueurs : les lignes 2..N remplies, dans l'ordre. */
export function conseilsCumules(conseils, n) {
  return ['2', '3', '5'].filter(k => Number(k) <= n).map(k => conseils?.[k]).filter(filledTxt).map(v => v.trim());
}

/** Sélecteur « On est 2 · 3 · 5 » (boutons aria-pressed). */
export function renderStack(stack) {
  const actif = stackValide(stack);
  return `<div class="stack" role="group" aria-labelledby="stack-label"><span class="stack-label" id="stack-label">On est</span>${STACKS.map(k =>
    `<button type="button" class="stack-btn" data-stack="${k}" aria-pressed="${k === actif}" aria-label="${k} joueurs">${k}</button>`).join('')}</div>`;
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
      <span class="ban-texte"><strong class="ban-nom" aria-hidden="true">${esc(opName(operators, b.id))}</strong>${typeof b.pct === 'number' ? `<span class="ban-info"><span class="num">${esc(b.pct)} %</span> des parties</span>` : ''}</span></li>`);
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
  return `<div class="ban-bloc" data-camp="${camp}"${hidden ? ' hidden' : ''}>
    <h3 class="comp-label">Nos bans</h3>
    <ol class="bans-liste" aria-label="Ordre de ban en ${CAMP_LABEL[camp].toLowerCase()}">${items.join('')}</ol>
    <p class="bans-regle">1 ban par round, cumulés jusqu'au changement de côté.${vises ? ` En face, les plus bannis : ${vises}.` : ''}${sources.length ? ` ${sources.join(' ')}` : ''}</p></div>`;
}

/** Bloc BANS de la carte : un bloc par camp joué (seul celui du camp actif est visible). */
function renderBans(map, operators, season, actif) {
  const blocs = CAMP_ORDER.map(c => renderBanBloc(map, operators, season, c, { hidden: c !== actif })).filter(Boolean);
  return blocs.length ? `<div class="comp-bans">${blocs.join('')}</div>` : '';
}

/** Camps qui ont au moins une compo (ordre Défense, Attaque). */
const campsAvecCompo = map => CAMP_ORDER.filter(c => (map?.compos?.[c] ?? []).length);

/** Bombsites des compos, dans l'ordre d'apparition (Défense puis Attaque) : index des onglets. */
export function sitesCompos(map) {
  const sites = [];
  for (const c of campsAvecCompo(map)) for (const co of map.compos[c]) if (!sites.includes(co.site)) sites.push(co.site);
  return sites;
}

/** Camp et bombsite réellement affichables pour une map (état invalide → valeurs par défaut). */
export function etatCompos(map, { camp, site } = {}) {
  const camps = campsAvecCompo(map);
  const n = sitesCompos(map).length;
  return {
    camp: camps.includes(camp) ? camp : camps[0] ?? (CAMP_ORDER.includes(camp) ? camp : 'def'),
    site: Number.isInteger(site) && site >= 0 && site < n ? site : 0,
    nSites: n,
  };
}

/** Contrôles des compos : variantes Défense / Attaque + onglets de bombsite (barre collante de la page). */
export function renderControles(map, { camp, site = 0 } = {}) {
  const camps = campsAvecCompo(map);
  const sites = sitesCompos(map);
  const { camp: actif, site: siteActif } = etatCompos(map, { camp, site });
  const variantes = camps.length > 1 ? `<div class="variantes" role="group" aria-label="Camp">${camps.map(c =>
    `<button type="button" class="variante" data-camp="${c}" aria-pressed="${c === actif}">${CAMP_LABEL[c]}</button>`).join('')}</div>` : '';
  const tabs = sites.map((s, i) => {
    const et = etageDe(map, s);
    return `<button type="button" role="tab" class="site-tab" id="site-tab-${i}" aria-controls="site-panel-${i}" aria-selected="${i === siteActif}" tabindex="${i === siteActif ? 0 : -1}">${et ? `<span class="site-etage">${esc(et)}</span>` : ''}<span class="site-nom">${esc(s)}</span></button>`;
  }).join('');
  return `<div class="compos-controles" data-camp="${camps.length ? actif : ''}">${variantes}
      ${sites.length ? `<div class="site-tabs" role="tablist" aria-label="Bombsite">${tabs}</div>` : ''}</div>`;
}

/** Onglet Compos : variantes Défense / Attaque, bombsites, carte BANS + PICKS (une compo visible), notes.
 *  `controles: false` : variantes et bombsites rendus à part (renderControles, barre collante). */
/** Bande des agents marqués bannis : un bouton par agent pour annuler, plus « Tout effacer ». */
export function renderBannis(bannis, operators) {
  const ids = bannisValides(bannis);
  if (!ids.length) return '';
  return `<div class="bannis" role="group" aria-label="Agents bannis en face"><span class="bannis-label">Bannis</span><ul class="bannis-liste">${ids.map(id =>
    `<li><button type="button" class="banni" data-ban="${esc(id)}" aria-pressed="true" aria-label="Annuler le ban de ${esc(opName(operators, id))}">${badge(operators, id, { size: 24, cls: 'badge-banni' })}<span>${esc(opName(operators, id))}</span><span class="banni-x" aria-hidden="true">×</span></button></li>`).join('')}</ul><button type="button" class="bannis-effacer">Tout effacer</button></div>`;
}

/** Bande « Qui joue ? » : un bouton par joueur (présent / absent) avec son meilleur rank. */
/* Icônes de rank dessinées pour le site (pas les visuels Ubisoft) : une gemme par palier,
   qui gagne des facettes en montant, la division (V … I) gravée dedans ; une étoile pour Champion. La couleur vient du CSS (data-palier). */
const GEMMES = [
  '',
  'M12 3 20 12 12 21 4 12Z',                                   // Cuivre : losange
  'M12 3 20 9 17 21H7L4 9Z',                                   // Bronze : pentagone
  'M7 3h10l4 9-4 9H7l-4-9Z',                                   // Argent : hexagone
  'M12 2 19 6 21 14 15 22H9L3 14 5 6Z',                        // Or : heptagone
  'M8 2h8l6 6v8l-6 6H8l-6-6V8Z',                               // Platine : octogone
  'M12 2 18 4 22 10 21 17 16 22H8L3 17 2 10 6 4Z',             // Émeraude : 9 facettes
  'M12 1 22 9 12 23 2 9Z M2 9h20',                             // Diamant : diamant taillé
  'M12 1.5 15 8.5 22.5 9.3 16.8 14.2 18.5 21.6 12 17.8 5.5 21.6 7.2 14.2 1.5 9.3 9 8.5Z', // Champion : étoile
];
/* Centrage optique du chiffre : centre visuel de chaque gemme (y) et encre réelle de chaque
   chiffre romain en Tomorrow 700 (mesurée au canvas : capitales = 0,74 em ; décalage = milieu de l'encre). */
const CENTRE_Y = [0, 12, 12.9, 12, 12.6, 12, 12.4, 14.2];
const ENCRE = { V: 0.355, IV: 0.565, III: 0.59, II: 0.4, I: 0.21 }; // milieu de l'encre, en em depuis le point d'origine
const TAILLE = { III: 7.4, IV: 8, V: 8.8, II: 8.8, I: 8.8 };
function chiffre(div, palier) {
  const fs = palier === 7 ? Math.min(TAILLE[div], 7.6) : TAILLE[div];
  const x = (12 - ENCRE[div] * fs).toFixed(2), y = (CENTRE_Y[palier] + 0.37 * fs).toFixed(2);
  return `<text class="rank-ico-div" x="${x}" y="${y}" font-size="${fs}">${div}</text>`;
}

export function iconeRank(rank) {
  const p = palierRank(rank);
  if (!p) return '';
  const [contour, ...facettes] = GEMMES[p].split(' M');
  const div = divisionRank(rank);
  return `<svg class="rank-ico" data-palier="${p}"${div ? ` data-div="${div}"` : ''} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="rank-ico-fond" d="${contour}"/>${facettes.length ? `<path class="rank-ico-facette" d="M${facettes.join(' M')}"/>` : ''}${div ? chiffre(div, p) : ''}</svg>`;
}

/** Libellé du rank : « En placement (N matchs) » tant que le jeu ne le dévoile pas (rank 0 mais des matchs joués). */
export function libelleRank(r) {
  if (!r) return '';
  if (r.rank === 0 && r.matchs > 0) return `En placement (${r.matchs} match${r.matchs > 1 ? 's' : ''})`;
  return nomRank(r.rank);
}

export function renderJoueurs(equipe, absents = []) {
  if (!equipe?.joueurs?.length) return '';
  const maj = equipe.maj && !Number.isNaN(Date.parse(equipe.maj)) ? new Date(equipe.maj).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';
  return `<div class="joueurs" role="group" aria-label="Qui joue ?"><span class="joueurs-label">Qui joue ?</span><ul class="joueurs-liste">${equipe.joueurs.map(j => {
    const r = j.rank?.flex ?? null; // rank Flex pour tout le monde (choix OLYCITY)
    const present = !absents.includes(j.alias);
    return `<li><button type="button" class="joueur" data-joueur="${esc(j.alias)}" aria-pressed="${present}">${r ? iconeRank(r.rank) : ''}<span class="joueur-nom">${esc(j.alias)}</span>${r ? `<span class="joueur-rank" data-palier="${palierRank(r.rank)}">${esc(libelleRank(r))}</span>` : ''}</button></li>`;
  }).join('')}</ul>${maj ? `<span class="joueurs-maj">Rank Flex et stats classé · ${esc(maj)}</span>` : ''}</div>`;
}

export function renderCompos(map, operators, { camp, site = 0, season, stack = STACK_DEFAUT, controles = true, bannis = [], equipe = null, absents = [], journal = null } = {}) {
  const joueurs = (equipe?.joueurs ?? []).filter(j => !absents.includes(j.alias));
  const taille = stackValide(stack);
  const lienStrats = `<a class="action-lien" href="${esc(stratsUrl(map))}" target="_blank" rel="noopener noreferrer">Ouvrir les strats ↗</a>`;
  const camps = CAMP_ORDER.filter(c => (map.compos?.[c] ?? []).length);
  const notesOuvertes = !camps.length;
  if (!camps.length && !CAMP_ORDER.some(c => (map.bans?.[c] ?? []).length)) {
    return `<p class="a-venir">Pas encore de compo pour cette map.${lienStrats}</p>${renderNotes(map, notesOuvertes)}`;
  }
  const { camp: actif, site: siteActif } = etatCompos(map, { camp, site });
  const bans = renderBans(map, operators, season, actif);
  const sites = sitesCompos(map);
  const reperes = reperesValides(map);
  const etageId = nom => (map.sites ?? []).find(x => x.nom === nom)?.etage ?? '';
  const panels = sites.map((s, i) => {
    const inner = CAMP_ORDER.filter(c => camps.includes(c)).map(c => {
      const co = (map.compos?.[c] ?? []).find(x => x.site === s);
      // Le panneau du bombsite gère la visibilité par site ; ici, seul le camp compte.
      const visible = c === actif;
      return co ? renderCompo(co, c, operators, etageDe(map, s), { hidden: !visible, site: i, stack: taille, bannis, joueurs, lieux: reperes?.lieux ?? null, etageId: etageId(s),
          resultats: journal ? { site: bilan(journal, map.slug, c, s), map: bilan(journal, map.slug, c) } : null })
        : `<p class="compo-absente" data-camp="${c}"${visible ? '' : ' hidden'}>Pas de compo ${c === 'def' ? 'défense' : 'attaque'} pour ce bombsite.</p>`;
    }).join('');
    return `<div class="site-panel" role="tabpanel" id="site-panel-${i}" aria-labelledby="site-tab-${i}"${i === siteActif ? '' : ' hidden'}>${inner}</div>`;
  }).join('');

  return `${controles ? renderControles(map, { camp, site }) : ''}
    <section class="comp-card" aria-labelledby="h-compo" data-camp="${camps.length ? actif : ''}">
      <header class="comp-header"><h2 class="comp-name sr-only" id="h-compo">Compos</h2>${renderJoueurs(equipe, absents)}${renderStack(taille)}</header>
      ${bans}
      ${sites.length ? `<div class="comp-picks"><div class="picks-tete"><h3 class="comp-label">Picks</h3>${renderBannis(bannis, operators) || '<p class="bannis-aide">Un agent banni ? Touchez-le.</p>'}</div>${panels}</div>`
        : '<p class="a-venir">Pas encore de compo pour cette map.</p>'}
    </section>
    ${renderBilanSites(map, journal)}
    ${renderNotes(map, notesOuvertes)}`;
}

const pctTxt = x => `${Math.round(x * 100)} %`;

/** Une case du bilan : « 6 / 7 · 86 % », la fourchette probable en titre, « peu de rounds » sinon. */
function caseBilan(s) {
  if (!s.n) return '<td class="bilan-vide">—</td>';
  const titre = `Entre ${pctTxt(s.bas)} et ${pctTxt(s.haut)} de victoires (fourchette probable)`;
  return `<td${s.peu ? ' class="bilan-peu"' : ''} title="${esc(titre)}"><span class="num">${s.g} / ${s.n}</span> · <strong class="num">${pctTxt(s.pct)}</strong>${s.peu ? ' <span class="bilan-note">peu de rounds</span>' : ''}</td>`;
}

/** « Bilan par bombsite » (journal des replays) : rounds gagnés par site et par camp, et deux repères
 *  quand l'échantillon suffit (site le plus sûr en défense, attaque à revoir). Rien sans round joué. */
export function renderBilanSites(map, journal) {
  if (!journal) return '';
  const b = bilanSites(journal, map);
  if (!b.n) return '';
  const lignes = (map.sites ?? []).map((s, i) => `<tr><th scope="row">${esc(s.nom)}</th>${caseBilan(b.def[i])}${caseBilan(b.atk[i])}</tr>`).join('');
  const reperes = [
    b.defSur ? `<li><span class="camp-label" data-camp="def">À choisir en défense</span> ${esc(b.defSur.site)} : ${b.defSur.g} sur ${b.defSur.n}</li>` : '',
    b.atkFaible ? `<li><span class="camp-label" data-camp="atk">Attaque à revoir</span> ${esc(b.atkFaible.site)} : ${b.atkFaible.g} sur ${b.atkFaible.n}</li>` : '',
  ].join('');
  return `<details class="notes bilan-sites"><summary><span class="notes-titre">Bilan par bombsite</span> <span class="notes-n num">${b.n} rounds</span></summary>
    ${reperes ? `<ul class="bilan-reperes">${reperes}</ul>` : ''}
    <table class="bilan-table"><thead><tr><th scope="col">Bombsite</th><th scope="col">Défense</th><th scope="col">Attaque</th></tr></thead><tbody>${lignes}</tbody></table>
    <p class="prov">Nos rounds classés et non classés lus dans les replays. Moins de 5 rounds : à prendre avec prudence.</p></details>`;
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

/** Onglet Plan : étages en onglets, un plan par étage (chargé à l'affichage), bombsites listés.
 *  `differe` (onglet caché) : aucune image chargée, l'adresse attend dans data-src. */
export function renderPlan(map, { etage, differe = false } = {}) {
  const etages = (map.etages ?? []).filter(e => localImg(e.image));
  if (!etages.length) return '<p class="a-venir">Plan non disponible pour cette map.</p>';
  const actif = Number.isInteger(etage) && etage >= 0 && etage < etages.length ? etage : etageInitial(map);
  const nSites = id => (map.sites ?? []).filter(s => s.etage === id).length;
  const tabs = etages.map((e, i) => `<button type="button" role="tab" class="etage-btn${nSites(e.id) ? ' a-site' : ''}" id="etage-${i}" aria-controls="etage-panel-${i}" aria-selected="${i === actif}" tabindex="${i === actif ? 0 : -1}"><span class="etage-nom">${esc(e.label)}</span>${nSites(e.id) ? `<span class="etage-n">${nSites(e.id) > 1 ? `${nSites(e.id)} sites` : 'Site'}</span>` : ''}</button>`).join('');
  const panels = etages.map((e, i) => `<figure class="plan-vue" role="tabpanel" id="etage-panel-${i}" aria-labelledby="etage-${i}"${i === actif ? '' : ' hidden'}>
      <img class="plan-img" ${differe ? 'data-src' : 'src'}="${esc(localImg(e.image))}" alt="Plan officiel Ubisoft : ${esc(e.label)}" width="1200" height="900"${i === actif ? '' : ' loading="lazy"'} decoding="async">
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
 *  `state` : { vue: 'compos' | 'plan', camp: 'def' | 'atk', site, etage, stack: 2 | 3 | 5 }. */
export function renderMapTool(map, operators, { season, vue = 'compos', camp = 'def', site = 0, etage, stack = STACK_DEFAUT, controles = true, bannis = [], equipe = null, absents = [], journal = null } = {}) {
  const v = vue === 'plan' ? 'plan' : 'compos';
  const strats = stratsUrl(map);
  const vues = [['compos', 'Compos'], ['plan', 'Plan']].map(([id, label]) =>
    `<button type="button" role="tab" class="vue-tab" id="vue-${id}" aria-controls="panel-${id}" aria-selected="${id === v}" tabindex="${id === v ? 0 : -1}">${label}</button>`).join('');
  const titreStrats = strats === STRATS_HOME ? 'Strats du groupe' : `Strats de ${map.nom}`;
  return `${renderHero(map, season)}
    <div class="vue-barre">
      <div class="vue-tabs" role="tablist" aria-label="Vue">${vues}</div>
      <a class="vue-tab vue-strats" href="${esc(strats)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(titreStrats)} sur strats.olycity.fr (nouvel onglet, Discord OLYCITY)">Strats <span aria-hidden="true">↗</span></a>
    </div>
    <div class="vue-panel" role="tabpanel" id="panel-compos" aria-labelledby="vue-compos"${v === 'compos' ? '' : ' hidden'}>${renderCompos(map, operators, { camp, site, season, stack, controles, bannis, equipe, absents, journal })}</div>
    <div class="vue-panel" role="tabpanel" id="panel-plan" aria-labelledby="vue-plan"${v === 'plan' ? '' : ' hidden'}>${renderPlan(map, { etage, differe: v !== 'plan' })}</div>`;
}

/** Map à afficher : ?m= valide, sinon dernière map retenue, sinon Banque, sinon la première. */
export function choisirMap(maps, demande, memoire) {
  const ok = s => (maps ?? []).some(m => m.slug === s);
  if (ok(demande)) return { slug: demande, inconnue: false };
  const repli = ok(memoire) ? memoire : ok('bank') ? 'bank' : maps?.[0]?.slug;
  return { slug: repli, inconnue: Boolean(demande) };
}
