// Mode Match (match.html) : état d'un match en cours et rendu en gros caractères, fonctions pures.
// Règle du classé Y11S4 : à chaque round, chaque équipe bannit 1 agent adverse ; les bans se cumulent
// jusqu'au changement de camp, où ils repartent de zéro.
import { escapeHtml as esc } from './html.mjs';
import { badge, opName } from './badge.mjs';
import { compoEffective, bannisValides, conseilsCumules, sitesCompos } from './render-map.mjs';
import { bilan, bilanMaps, PEU_MAP } from './journal.mjs';

export const CAMPS_MATCH = ['atk', 'def'];
const AUTRE = { atk: 'def', def: 'atk' };
const LABEL = { atk: 'Attaque', def: 'Défense' };
const entier = (v, min, max, defaut) => (Number.isInteger(v) && v >= min && v <= max ? v : defaut);

/** État de départ : première map, attaque, premier bombsite, round 1, aucun ban. */
export function matchVide(maps, slug) {
  const m = maps.find(x => x.slug === slug) ?? maps[0];
  return { slug: m?.slug ?? '', camp: 'atk', site: 0, round: 1, roundCamp: 1, bansFace: [], nosBans: [], proposees: [] };
}

/** État relu (localStorage) et validé contre les données ; matchVide sinon. */
export function lireMatch(brut, maps) {
  const vide = matchVide(maps);
  if (!brut || typeof brut !== 'object') return vide;
  const map = maps.find(m => m.slug === brut.slug);
  if (!map) return vide;
  const camp = CAMPS_MATCH.includes(brut.camp) ? brut.camp : 'atk';
  const round = entier(brut.round, 1, 20, 1);
  const roundCamp = Number.isInteger(brut.roundCamp) ? Math.min(round, Math.max(1, brut.roundCamp)) : 1;
  const cap = l => bannisValides(l).slice(0, roundCamp);
  return {
    slug: map.slug, camp, site: entier(brut.site, 0, Math.max(0, sitesCompos(map).length - 1), 0), round, roundCamp,
    bansFace: cap(brut.bansFace), nosBans: cap(brut.nosBans),
    proposees: [...new Set((Array.isArray(brut.proposees) ? brut.proposees : []).filter(s => maps.some(m => m.slug === s)))],
  };
}

/** Bascule un ban (ajout plafonné : 1 par round joué dans ce camp ; retrait toujours possible). */
function basculer(liste, id, cap) {
  if (liste.includes(id)) return liste.filter(x => x !== id);
  return liste.length < cap ? [...liste, id] : liste;
}

/** Actions du match : chacune renvoie un nouvel état. */
export const actionsMatch = {
  map: (e, slug, maps) => (maps.some(m => m.slug === slug) ? { ...matchVide(maps, slug), camp: e.camp, proposees: e.proposees } : e),
  camp: (e, camp) => (CAMPS_MATCH.includes(camp) && camp !== e.camp ? { ...e, camp, site: 0 } : e),
  site: (e, i) => ({ ...e, site: i }),
  banFace: (e, id) => ({ ...e, bansFace: basculer(e.bansFace, id, e.roundCamp) }),
  notreBan: (e, id) => ({ ...e, nosBans: basculer(e.nosBans, id, e.roundCamp) }),
  roundSuivant: e => ({ ...e, round: Math.min(20, e.round + 1), roundCamp: Math.min(20, e.roundCamp + 1) }),
  // Changement de camp : bans remis à zéro, le compteur de rounds continue.
  changerCamp: e => ({ ...e, camp: AUTRE[e.camp], site: 0, round: Math.min(20, e.round + 1), roundCamp: 1, bansFace: [], nosBans: [] }),
  nouveauMatch: e => ({ ...e, round: 1, roundCamp: 1, bansFace: [], nosBans: [] }),
  proposer: (e, slug) => ({ ...e, proposees: e.proposees.includes(slug) ? e.proposees.filter(s => s !== slug) : [...e.proposees, slug] }),
  viderVote: e => ({ ...e, proposees: [] }),
};

/** Compo du camp et du bombsite choisis (undefined si absente). */
export function compoDuMatch(map, e) {
  const nom = sitesCompos(map)[e.site];
  return (map?.compos?.[e.camp] ?? []).find(c => c.site === nom);
}

const pct = x => `${Math.round(x * 100)} %`;

/** Barre de réglage : map, camp, bombsites, round et ses boutons. */
export function renderBarreMatch(maps, map, e) {
  const options = maps.map(m => `<option value="${esc(m.slug)}"${m.slug === map.slug ? ' selected' : ''}>${esc(m.nom)}</option>`).join('');
  const camps = CAMPS_MATCH.map(c => `<button type="button" class="m-camp" data-camp="${c}" aria-pressed="${c === e.camp}">${LABEL[c]}</button>`).join('');
  const sites = sitesCompos(map).map((s, i) => `<button type="button" class="m-site" data-site="${i}" aria-pressed="${i === e.site}" title="${esc(s)}">${esc(s)}</button>`).join('');
  return `<div class="m-barre" data-camp="${e.camp}">
    <label class="m-map"><span class="sr-only">Map</span><select id="m-map">${options}</select></label>
    <div class="m-camps" role="group" aria-label="Camp">${camps}</div>
    <div class="m-sites" role="group" aria-label="Bombsite">${sites}</div>
    <div class="m-round"><span class="m-round-n">Round <strong class="num">${e.round}</strong></span>
      <button type="button" class="m-btn" data-action="roundSuivant">Round suivant</button>
      <button type="button" class="m-btn" data-action="changerCamp">Changer de camp</button>
      <button type="button" class="m-btn m-btn-discret" data-action="nouveauMatch">Nouveau match</button></div></div>`;
}

/** Vue du round, en gros : nos bans à faire, bans d'en face, 5 picks (remplaçants appliqués), le round.
 *  `compact` : version mini-fenêtre (moins de texte). */
export function renderVueMatch(map, operators, journal, e, { compact = false } = {}) {
  const compo = compoDuMatch(map, e);
  const cap = e.roundCamp;
  const nosBans = (map.bans?.[AUTRE[e.camp]] ?? []).map(id => {
    const fait = e.nosBans.includes(id);
    const plein = !fait && e.nosBans.length >= cap;
    return `<li><button type="button" class="m-ban m-notre" data-notre="${esc(id)}" aria-pressed="${fait}"${plein ? ' disabled' : ''}>${badge(operators, id, { size: 40, cls: 'badge-m' })}<span>${esc(opName(operators, id))}</span></button></li>`;
  }).join('');
  const face = e.bansFace.map(id => `<li><button type="button" class="m-ban m-face" data-face="${esc(id)}" aria-pressed="true" aria-label="Annuler le ban de ${esc(opName(operators, id))}">${badge(operators, id, { size: 32, cls: 'badge-m' })}<span>${esc(opName(operators, id))}</span><span aria-hidden="true">×</span></button></li>`).join('');
  const picks = compo ? [...compoEffective(compo, e.bansFace).values()].map(a => {
    if (!a.id) return `<li class="m-pick m-pick-vide"><span class="m-poste">${esc(a.poste)}</span><strong class="m-nom">Plus de remplaçant</strong></li>`;
    const plein = e.bansFace.length >= cap;
    return `<li class="m-pick${a.remplace ? ' m-remplace' : ''}"><span class="m-poste">${esc(a.poste)}</span>
      <button type="button" class="m-portrait" data-face="${esc(a.id)}" aria-pressed="false"${plein ? ' disabled' : ''} aria-label="${esc(opName(operators, a.id))} banni en face">${badge(operators, a.id, { size: compact ? 56 : 88, cls: 'badge-m' })}</button>
      <strong class="m-nom">${esc(opName(operators, a.id))}</strong>${a.remplace ? `<span class="m-alaplace">à la place de ${esc(opName(operators, a.remplace))}</span>` : ''}</li>`;
  }).join('') : '';
  const conseils = compo ? conseilsCumules(compo.conseils, 5) : [];
  const b = journal ? bilan(journal, map.slug, e.camp, sitesCompos(map)[e.site]) : { n: 0 };
  const site = sitesCompos(map)[e.site] ?? '';
  return `<section class="m-vue${compact ? ' m-compact' : ''}" data-camp="${e.camp}" aria-label="Round en cours">
    <header class="m-tete"><h2 class="m-titre">${esc(map.nom)} <span class="m-camp-l">${LABEL[e.camp]}</span></h2>
      <p class="m-site-l">${esc(site)} · round <span class="num">${e.round}</span></p></header>
    <div class="m-bans">
      <div class="m-bans-bloc"><h3 class="m-label">Nos bans <span class="num">${e.nosBans.length}/${cap}</span></h3><ul class="m-liste">${nosBans || '<li class="m-vide">Pas de ban conseillé</li>'}</ul></div>
      <div class="m-bans-bloc"><h3 class="m-label">Bannis en face <span class="num">${e.bansFace.length}/${cap}</span></h3><ul class="m-liste">${face || `<li class="m-vide">${compact ? 'Touchez un pick banni' : 'Un de nos agents banni ? Touchez son portrait.'}</li>`}</ul></div>
    </div>
    ${compo ? `<ol class="m-picks">${picks}</ol>` : `<p class="a-venir">Pas de compo ${e.camp === 'def' ? 'défense' : 'attaque'} pour ce bombsite.</p>`}
    ${!compact && conseils.length ? `<div class="m-conseils"><h3 class="m-label">Le round</h3><ul>${conseils.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
    ${!compact && b.n ? `<p class="m-chez"><span class="m-label">Chez nous</span> <span class="num">${b.g} sur ${b.n}</span> rounds gagnés ici ${e.camp === 'def' ? 'en défense' : 'en attaque'}.</p>` : ''}
  </section>`;
}

/** Vote de map : les maps proposées en jeu, classées par notre bilan (journal des replays). */
export function renderVote(maps, journal, e) {
  const chips = maps.map(m => `<li><button type="button" class="m-chip" data-proposer="${esc(m.slug)}" aria-pressed="${e.proposees.includes(m.slug)}">${esc(m.nom)}</button></li>`).join('');
  const lignes = e.proposees.length ? bilanMaps(journal, maps, e.proposees).map((m, i) => {
    const barre = m.n ? `<span class="v-barre" aria-hidden="true"><span class="v-fourchette" style="left:${Math.round(m.bas * 100)}%;width:${Math.max(2, Math.round((m.haut - m.bas) * 100))}%"></span><span class="v-point" style="left:${Math.round(m.pct * 100)}%"></span></span>` : '';
    const texte = m.n ? `<strong class="num">${pct(m.pct)}</strong> <span class="num">${m.g} / ${m.n}</span> rounds${m.peu ? ' · <span class="v-peu">peu de rounds</span>' : ''}` : '<span class="v-peu">jamais jouée chez nous</span>';
    return `<li class="v-ligne${i === 0 && m.n && !m.peu ? ' v-top' : ''}"><span class="v-nom">${esc(m.nom)}</span>${barre}<span class="v-texte">${texte}</span></li>`;
  }).join('') : '';
  return `<details class="m-vote"${e.proposees.length ? ' open' : ''}><summary><span class="m-label">Vote de map</span> <span class="m-vote-aide">Touchez les maps proposées : on les classe selon nos rounds gagnés.</span></summary>
    <ul class="m-chips">${chips}</ul>
    ${lignes ? `<ol class="v-liste">${lignes}</ol><p class="prov">Barre : fourchette probable de victoire (95 %). Moins de ${PEU_MAP} rounds : peu fiable. <button type="button" class="m-btn m-btn-discret" data-action="viderVote">Effacer le vote</button></p>` : ''}
  </details>`;
}
