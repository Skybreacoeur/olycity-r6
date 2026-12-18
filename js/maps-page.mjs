// Outil Maps (index.html?m=<map>&c=<camp>&s=<bombsite>&v=plan&n=<groupe>&b=<bannis>) : sélecteur de maps,
// barre collante camp + bombsite, hero, onglets Compos | Plan, sans rechargement.
// L'URL porte tout l'état (lien partageable) ; changer de map ajoute une entrée d'historique
// (Retour = map précédente), le reste remplace l'entrée courante.
import { loadJson } from './data.mjs';
import { renderMapPicker, renderMapTool, renderCompos, renderControles, etatCompos, compoEffective, renderReperes } from './render-map.mjs';
import { opName } from './badge.mjs';
import { lireEquipe } from './equipe.mjs';
import { lireJournal } from './journal.mjs';
import {
  lireUrl, ecrireUrl, lireMemoire, memoriser, resoudreEtat, voisine, filtrerMaps, raccourci, decrireCible,
} from './nav-state.mjs';
import { escapeHtml } from './html.mjs';

const CLE = 'olycity-r6:map';
const CLE_STACK = 'olycity-r6:stack';
const CLE_ETAT = 'olycity-r6:etat';
const CLE_ABSENTS = 'olycity-r6:absents';
const pickerZone = document.getElementById('picker-zone');
const pickerRoot = document.getElementById('picker-root');
const ctrlRoot = document.getElementById('ctrl-root');
const toolRoot = document.getElementById('tool-root');
const statut = document.getElementById('statut');
const champ = document.getElementById('recherche');
const boutonRecherche = document.getElementById('recherche-btn');
const reduit = matchMedia('(prefers-reduced-motion: reduce)');

const stockage = cle => ({
  lire() { try { return localStorage.getItem(cle); } catch { return null; } },
  ecrire(v) { try { localStorage.setItem(cle, v); } catch { /* stockage indisponible */ } },
});
const memoire = stockage(CLE);
const memoireStack = stockage(CLE_STACK);
const memoireEtat = stockage(CLE_ETAT);
const memoireAbsents = stockage(CLE_ABSENTS);

/** Onglets au clavier : flèches, Début, Fin (focus suit la sélection). */
function arrowNav(tabs, select) {
  tabs.forEach((t, i) => t.addEventListener('keydown', ev => {
    const n = tabs.length;
    const k = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[ev.key];
    if (k === undefined) return;
    const j = (k + n) % n;
    select(j); tabs[j].focus(); ev.preventDefault();
  }));
}

/** Groupe d'onglets role=tab ↔ panneaux (aria-selected, tabindex, hidden). */
function tabGroup(tabs, onSelect) {
  const select = i => {
    tabs.forEach((t, k) => {
      t.setAttribute('aria-selected', String(k === i));
      t.tabIndex = k === i ? 0 : -1;
      const p = document.getElementById(t.getAttribute('aria-controls'));
      if (p) p.hidden = k !== i;
    });
    onSelect?.(i);
  };
  tabs.forEach((t, i) => t.addEventListener('click', () => select(i)));
  arrowNav(tabs, select);
  return select;
}

let maps = [], operators = [], season = null, equipe = null, journal = null;
let absents = (() => { try { const v = JSON.parse(memoireAbsents.lire() ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } })();
let parMap = lireMemoire(memoireEtat.lire());
const etat = { slug: null, vue: 'compos', camp: 'def', site: 0, stack: 2, bannis: [] };
const actions = { camp: null, site: null, etage: null };
const mapDe = slug => maps.find(m => m.slug === slug);

/** URL (pushState si la map change, sinon replaceState) et mémoire locale à jour. */
function synchroniser({ push = false } = {}) {
  const query = ecrireUrl(etat);
  if (query !== location.search) history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + query + location.hash);
  memoire.ecrire(etat.slug);
  parMap = memoriser(parMap, etat.slug, { camp: etat.camp, site: etat.site });
  memoireEtat.ecrire(JSON.stringify(parMap));
}

/** Charge les plans de l'onglet Plan (différés tant qu'il est caché). */
function chargerPlans() {
  toolRoot.querySelectorAll('img.plan-img[data-src]').forEach(img => {
    img.loading = img.closest('[hidden]') ? 'lazy' : 'eager'; // étages cachés : chargés à l'ouverture
    img.src = img.dataset.src; img.removeAttribute('data-src');
  });
}

/** Précharge le visuel d'une map (survol, focus ou toucher de sa vignette), une seule fois. */
const prechargees = new Map();
function prechargerHero(slug) {
  const src = mapDe(slug)?.visuel;
  if (!src || prechargees.has(src) || slug === etat.slug) return;
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  prechargees.set(src, img);
}

/** Copie dans `etat` les seuls champs de navigation d'un état résolu. */
function appliquer({ slug, camp, site, vue, stack, bannis = [] }) {
  Object.assign(etat, { slug, camp, site, vue, stack, bannis });
}

function bindTool() {
  tabGroup([...toolRoot.querySelectorAll('.vue-tab[role="tab"]')], i => {
    etat.vue = i === 1 ? 'plan' : 'compos';
    if (etat.vue === 'plan') { actions.etage?.(); chargerPlans(); }
    synchroniser();
  });
  bindCompos();

  // Plan : étages (onglets) et liste des bombsites qui ouvre l'étage concerné.
  const etages = [...toolRoot.querySelectorAll('.etage-btn')];
  const choisirEtage = tabGroup(etages, i => {
    toolRoot.querySelectorAll('.plan-site').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.etage) === i)));
  });
  toolRoot.querySelectorAll('.plan-site').forEach(b => b.addEventListener('click', () => choisirEtage(Number(b.dataset.etage))));
  const sel = etages.findIndex(t => t.getAttribute('aria-selected') === 'true');
  if (sel >= 0) toolRoot.querySelectorAll('.plan-site').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.etage) === sel)));
  // Bombsite choisi dans la barre → son étage sur le plan.
  actions.etage = () => {
    const nom = ctrlRoot.querySelectorAll('.site-tab .site-nom')[etat.site]?.textContent;
    const b = [...toolRoot.querySelectorAll('.plan-site')].find(x => x.querySelector('.site-nom')?.textContent === nom);
    if (b) choisirEtage(Number(b.dataset.etage));
  };
}

/** Taille du groupe : redessine l'onglet Compos (même camp, même bombsite), mémorise le choix
 *  pour toutes les maps et rend le focus au bouton choisi. */
function choisirStack(k) {
  etat.stack = Number(k);
  memoireStack.ecrire(String(etat.stack));
  const panel = redessinerCompos();
  if (!panel) return;
  panel.querySelector(`.stack-btn[data-stack="${etat.stack}"]`)?.focus();
  if (statut) statut.textContent = etat.stack === 5 ? 'Compo complète affichée' : `Vos ${etat.stack} picks affichés`;
}

/** Redessine l'onglet Compos avec l'état courant (camp, bombsite, taille, bannis) ; renvoie le panneau. */
function redessinerCompos() {
  const map = mapDe(etat.slug);
  const panel = document.getElementById('panel-compos');
  if (!map || !panel) return null;
  panel.innerHTML = renderCompos(map, operators, { camp: etat.camp, site: etat.site, season, stack: etat.stack, controles: false, bannis: etat.bannis, equipe, absents, journal });
  bindCompos();
  synchroniser();
  return panel;
}

/** Compo affichée (camp et bombsite courants), ou undefined. */
function compoVisible() {
  const map = mapDe(etat.slug);
  const nom = ctrlRoot.querySelectorAll('.site-tab .site-nom')[etat.site]?.textContent;
  return (map?.compos?.[etat.camp] ?? []).find(c => c.site === nom);
}

/** Marque un agent banni (ou annule) : la carte montre son remplaçant, l'URL garde la liste. */
/** Transition de vue native (morph des cartes) si dispo et mouvement autorisé, sinon direct. */
function animer(maj) {
  if (!document.startViewTransition || reduit.matches) { maj(); return; }
  const t = document.startViewTransition(maj);
  // Transition interrompue (changement de page, autre clic) : rejet attendu, sans effet sur l'état.
  for (const p of [t.ready, t.finished, t.updateCallbackDone]) p.catch(() => {});
}

function basculerBan(id) {
  const avant = compoVisible();
  const deja = etat.bannis.includes(id);
  etat.bannis = deja ? etat.bannis.filter(x => x !== id) : [...etat.bannis, id];
  animer(() => apresBan(id, deja, avant));
}

function apresBan(id, deja, avant) {
  const panel = redessinerCompos();
  if (!panel) return;
  if (!deja) panel.querySelector(`.banni[data-ban="${CSS.escape(id)}"]`)?.classList.add('nouveau');
  const nom = opName(operators, id);
  let msg = deja ? `Ban de ${nom} annulé` : `${nom} banni`;
  let cible = panel.querySelector(`.comp-card [data-ban="${CSS.escape(id)}"]:not(.banni)`);
  if (!deja && avant) {
    const e = [...compoEffective(avant, etat.bannis).values()].find(x => x.remplace === id);
    if (e?.id) { msg += ` : ${opName(operators, e.id)} à la place`; cible = panel.querySelector(`.site-panel:not([hidden]) .compo:not([hidden]) [data-ban="${CSS.escape(e.id)}"]`); }
    else if (e) msg += ' : plus de remplaçant';
  }
  (cible ?? panel.querySelector('.banni') ?? panel.querySelector('.stack-btn[aria-pressed="true"]'))?.focus({ preventScroll: true });
  if (statut) statut.textContent = msg;
}

/** Variantes Défense / Attaque (aria-pressed) et bombsites (onglets) de la barre, liés aux panneaux. */
function bindCompos() {
  const ctrl = ctrlRoot.querySelector('.compos-controles');
  const card = toolRoot.querySelector('.comp-card');
  const panels = [...toolRoot.querySelectorAll('.site-panel')];
  const montrerCamp = () => {
    if (ctrl) ctrl.dataset.camp = etat.camp;
    if (card) card.dataset.camp = etat.camp;
    ctrlRoot.querySelectorAll('.variante').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.camp === etat.camp)));
    panels.forEach(p => p.querySelectorAll('.compo, .compo-absente').forEach(c => { c.hidden = c.dataset.camp !== etat.camp; }));
    toolRoot.querySelectorAll('.ban-bloc').forEach(b => { b.hidden = b.dataset.camp !== etat.camp; });
  };
  const variantes = [...ctrlRoot.querySelectorAll('.variante')];
  actions.camp = camp => {
    if (!variantes.some(b => b.dataset.camp === camp)) return false;
    etat.camp = camp; montrerCamp(); synchroniser(); return true;
  };
  variantes.forEach(b => { b.onclick = () => actions.camp(b.dataset.camp); });
  const tabs = [...ctrlRoot.querySelectorAll('.site-tab')];
  // Les onglets de la barre survivent au changement de taille de groupe : on ne les relie qu'une fois.
  if (!ctrlRoot.dataset.lie) {
    ctrlRoot.dataset.lie = '1';
    const choisirSite = tabGroup(tabs, i => {
      etat.site = i;
      if (etat.vue === 'plan') actions.etage?.();
      synchroniser();
    });
    actions.site = i => { if (i < 0 || i >= tabs.length) return false; choisirSite(i); return true; };
  } else {
    // Nouveau panneau Compos : on rattache la visibilité des panneaux au bombsite actif.
    panels.forEach((p, i) => { p.hidden = i !== etat.site; });
  }
  toolRoot.querySelectorAll('.stack-btn').forEach(b => b.addEventListener('click', () => {
    if (Number(b.dataset.stack) !== etat.stack) choisirStack(b.dataset.stack);
  }));
}

/** Entrée échelonnée des picks : seulement juste après un nouveau rendu de map (classe retirée ensuite). */
let tEntree;
function marquerEntree() {
  clearTimeout(tEntree);
  toolRoot.classList.add('entree');
  tEntree = setTimeout(() => toolRoot.classList.remove('entree'), 400);
}

/** Affiche l'état courant (sans recharger) : barre, outil, titre, sélecteur. */
function afficher({ annoncer = false, notice = '', push = false } = {}) {
  const map = mapDe(etat.slug);
  if (!map) return;
  const valide = etatCompos(map, etat);
  etat.camp = valide.camp; etat.site = valide.site;
  ctrlRoot.innerHTML = renderControles(map, etat);
  delete ctrlRoot.dataset.lie;
  toolRoot.innerHTML = (notice ? `<p class="notice">${escapeHtml(notice)}</p>` : '')
    + renderMapTool(map, operators, { season, vue: etat.vue, camp: etat.camp, site: etat.site, stack: etat.stack, controles: false, bannis: etat.bannis, equipe, absents, journal });
  bindTool();
  marquerEntree();
  if (etat.vue === 'plan') actions.etage?.();
  document.title = `${map.nom} — OLYCITY R6`;
  synchroniser({ push });
  pickerRoot.querySelectorAll('.map-chip').forEach(a => {
    if (a.dataset.slug === etat.slug) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
  const chip = pickerRoot.querySelector('.map-chip[aria-current="true"]');
  const liste = pickerRoot.querySelector('.map-picker-liste');
  // Centre la vignette active dans la bande (mobile) sans faire défiler la page.
  if (chip && liste && liste.scrollWidth > liste.clientWidth) {
    liste.scrollTo({ left: chip.offsetLeft - (liste.clientWidth - chip.offsetWidth) / 2, behavior: reduit.matches ? 'auto' : 'smooth' });
  }
  if (annoncer && statut) statut.textContent = `${map.nom} affichée`;
}

/** Change de map : camp et bombsite retenus pour cette map, sinon camp courant et 1er bombsite. */
function allerA(slug, { annoncer = true } = {}) {
  if (!mapDe(slug)) return;
  if (slug === etat.slug) return;
  appliquer({ ...resoudreEtat({ maps, url: { slug }, memoire: parMap, courant: etat }), stack: etat.stack });
  afficher({ annoncer, push: true });
}

/* ── « Où c'est ? » : plan annoté de l'étage, ouvert depuis un endroit cité dans « Le round » ── */
const fenetre = document.getElementById('reperes');
// Noms et positions des pièces sur nos plans : chargés une fois, à la première ouverture (ou au repos).
let piecesCharge = null;
const chargerPieces = () => (piecesCharge ??= fetch('data/pieces.json').then(r => (r.ok ? r.json() : {})).catch(() => { piecesCharge = null; return {}; }));
(window.requestIdleCallback ?? (f => setTimeout(f, 1500)))(() => chargerPieces());
async function ouvrirReperes(opts) {
  const map = mapDe(etat.slug);
  if (!map || !fenetre) return;
  const pieces = map.reperes?.pieces === true ? (await chargerPieces())[map.slug] ?? null : null;
  const html = renderReperes(map, { ...opts, pieces });
  if (!html) return;
  fenetre.innerHTML = html;
  fenetre.dataset.lieu = Number.isInteger(opts.lieu) ? String(opts.lieu) : '';
  if (!fenetre.open) fenetre.showModal();
  // Mobile : plan agrandi et défilable, on le centre.
  // Mobile : plan agrandi et défilable, centré sur la pièce cherchée (sinon au milieu).
  const fig = fenetre.querySelector('.reperes-fig');
  const centrer = () => {
    if (!fig || fig.scrollWidth <= fig.clientWidth) return;
    const cible = fig.querySelector('.piece-cible');
    if (!cible) { fig.scrollLeft = (fig.scrollWidth - fig.clientWidth) / 2; return; }
    const c = cible.getBoundingClientRect(), f = fig.getBoundingClientRect();
    fig.scrollLeft += c.left + c.width / 2 - (f.left + f.width / 2);
  };
  centrer(); fenetre.querySelector('.reperes-img')?.addEventListener('load', centrer, { once: true });
  fenetre.querySelector('.reperes-etage[aria-pressed="true"]')?.focus();
}
fenetre?.addEventListener('click', ev => {
  if (ev.target === fenetre || ev.target.closest('[data-fermer]')) { fenetre.close(); return; } // clic hors du cadre ou ×
  const et = ev.target.closest('.reperes-etage');
  if (et) { ouvrirReperes({ etage: et.dataset.etage, lieu: fenetre.dataset.lieu ? Number(fenetre.dataset.lieu) : undefined, choix: true }); return; }
  const plan = ev.target.closest('.reperes-plan');
  if (plan) {
    const i = (mapDe(etat.slug)?.etages ?? []).findIndex(e => e.id === plan.dataset.etage);
    fenetre.close();
    toolRoot.querySelector('#vue-plan')?.click();
    if (i >= 0) toolRoot.querySelector(`#etage-${i}`)?.click();
    toolRoot.querySelector('.vue-barre')?.scrollIntoView({ block: 'start', behavior: reduit.matches ? 'auto' : 'smooth' });
  }
});

/* ── Agents bannis (délégation : le panneau Compos est redessiné à chaque changement) ── */
toolRoot.addEventListener('click', ev => {
  const lieu = ev.target.closest('.lieu, .ou-cest');
  if (lieu) {
    // Un endroit : étage du bombsite affiché de préférence (une pièce peut exister sur plusieurs étages).
    const etageSite = lieu.closest('.conseil')?.querySelector('.ou-cest')?.dataset.etage;
    ouvrirReperes(lieu.classList.contains('lieu') ? { lieu: Number(lieu.dataset.lieu), etage: etageSite } : { etage: lieu.dataset.etage });
    return;
  }
  const joueur = ev.target.closest('.joueur');
  if (joueur) {
    const alias = joueur.dataset.joueur;
    absents = absents.includes(alias) ? absents.filter(x => x !== alias) : [...absents, alias];
    memoireAbsents.ecrire(JSON.stringify(absents));
    redessinerCompos()?.querySelector(`.joueur[data-joueur="${CSS.escape(alias)}"]`)?.focus({ preventScroll: true });
    if (statut) statut.textContent = `${alias} ${absents.includes(alias) ? 'absent' : 'présent'}`;
    return;
  }
  const effacer = ev.target.closest('.bannis-effacer');
  if (effacer) {
    etat.bannis = [];
    redessinerCompos()?.querySelector('.stack-btn[aria-pressed="true"]')?.focus({ preventScroll: true });
    if (statut) statut.textContent = 'Bans effacés';
    return;
  }
  const b = ev.target.closest('[data-ban]');
  if (b && toolRoot.contains(b)) basculerBan(b.dataset.ban);
});

/* ── Recherche de map ── */
function filtrer() {
  const trouves = filtrerMaps(maps, champ.value);
  pickerRoot.querySelectorAll('.map-picker-liste > li').forEach(li => {
    const slug = li.querySelector('.map-chip')?.dataset.slug;
    li.hidden = !trouves.includes(slug);
    li.querySelector('.map-chip')?.classList.toggle('premier', Boolean(champ.value.trim()) && slug === trouves[0]);
  });
  return trouves;
}
function ouvrirRecherche() {
  pickerZone.classList.add('cherche');
  boutonRecherche.setAttribute('aria-expanded', 'true');
  champ.focus(); champ.select();
}
function fermerRecherche({ rendreFocus = false } = {}) {
  champ.value = ''; filtrer();
  pickerZone.classList.remove('cherche');
  boutonRecherche.setAttribute('aria-expanded', 'false');
  if (rendreFocus) boutonRecherche.offsetParent ? boutonRecherche.focus() : champ.blur();
}
boutonRecherche.addEventListener('click', () => (pickerZone.classList.contains('cherche') ? fermerRecherche() : ouvrirRecherche()));
champ.addEventListener('input', filtrer);
champ.addEventListener('keydown', ev => {
  if (ev.key === 'Enter') {
    ev.preventDefault();
    const [premier] = filtrer();
    if (premier) { fermerRecherche(); champ.blur(); allerA(premier); }
  } else if (ev.key === 'Escape') {
    ev.preventDefault(); fermerRecherche({ rendreFocus: true });
  }
});
// Sortie du champ vide : on referme après le tap éventuel sur une vignette (la bande ne bouge pas sous le doigt).
champ.addEventListener('blur', () => setTimeout(() => {
  if (document.activeElement !== champ && !champ.value.trim()) fermerRecherche();
}, 300));

/* ── Raccourcis clavier ── */
document.addEventListener('keydown', ev => {
  if (ev.defaultPrevented || !etat.slug) return;
  const action = raccourci(ev, decrireCible(document.activeElement));
  if (!action) return;
  let fait = true;
  if (action.type === 'recherche') ouvrirRecherche();
  else if (action.type === 'map') allerA(voisine(maps, etat.slug, action.delta));
  else if (action.type === 'camp') fait = actions.camp?.(action.camp) ?? false;
  else if (action.type === 'site') fait = actions.site?.(action.index) ?? false;
  if (fait) ev.preventDefault();
});

/* ── Historique : Retour / Avancer ── */
addEventListener('popstate', () => {
  const url = lireUrl(location.search, maps);
  appliquer(resoudreEtat({ maps, url, derniere: etat.slug, memoire: parMap, stack: etat.stack, courant: etat }));
  afficher({ annoncer: true });
});

try {
  // Les 4 fichiers partent en même temps (les stats d'équipe sont facultatives : absentes = null).
  let brutEquipe, brutJournal;
  [maps, operators, season, brutEquipe, brutJournal] = await Promise.all([
    loadJson('data/maps.json'), loadJson('data/operators.json'), loadJson('data/season.json'),
    loadJson('data/equipe.json').catch(() => null), loadJson('data/journal.json').catch(() => null)]);
  equipe = lireEquipe(brutEquipe);
  journal = lireJournal(brutJournal);
  const url = lireUrl(location.search, maps);
  const depart = resoudreEtat({ maps, url, derniere: memoire.lire(), memoire: parMap, stack: memoireStack.lire() });
  const { inconnue } = depart;
  appliquer(depart);
  pickerRoot.innerHTML = renderMapPicker(maps, etat.slug);
  pickerRoot.addEventListener('click', ev => {
    const a = ev.target.closest('.map-chip');
    if (!a || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    if (champ.value) fermerRecherche();
    allerA(a.dataset.slug);
  });
  for (const type of ['pointerenter', 'focusin', 'touchstart']) {
    pickerRoot.addEventListener(type, ev => {
      const a = ev.target.closest?.('.map-chip');
      if (a) prechargerHero(a.dataset.slug);
    }, { capture: type === 'pointerenter', passive: true });
  }
  const nom = mapDe(etat.slug)?.nom ?? etat.slug;
  afficher({ notice: inconnue ? `Map inconnue : « ${inconnue} ». ${nom} affichée.` : '' });
} catch (e) {
  console.error(e);
  toolRoot.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées. Recharge la page.</p>';
}
