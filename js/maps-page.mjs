// Outil Maps (index.html?m=<slug>) : sélecteur de maps, hero, onglets Compos | Plan, sans rechargement.
import { loadJson } from './data.mjs';
import { renderMapPicker, renderMapTool, choisirMap } from './render-map.mjs';
import { escapeHtml } from './html.mjs';

const CLE = 'olycity-r6:map';
const pickerRoot = document.getElementById('picker-root');
const toolRoot = document.getElementById('tool-root');
const statut = document.getElementById('statut');
const reduit = matchMedia('(prefers-reduced-motion: reduce)');

const memoire = {
  lire() { try { return localStorage.getItem(CLE); } catch { return null; } },
  ecrire(v) { try { localStorage.setItem(CLE, v); } catch { /* stockage indisponible */ } },
};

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

let maps = [], operators = [], season = null;
const etat = { slug: null, vue: 'compos', camp: 'def', site: 0 };

function bindTool() {
  tabGroup([...toolRoot.querySelectorAll('.vue-tab[role="tab"]')], i => { etat.vue = i === 1 ? 'plan' : 'compos'; });

  // Compos : variantes Défense / Attaque (aria-pressed) et bombsites (onglets).
  const ctrl = toolRoot.querySelector('.compos-controles');
  const card = toolRoot.querySelector('.comp-card');
  const panels = [...toolRoot.querySelectorAll('.site-panel')];
  const montrerCamp = () => {
    if (ctrl) ctrl.dataset.camp = etat.camp;
    if (card) card.dataset.camp = etat.camp;
    toolRoot.querySelectorAll('.variante').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.camp === etat.camp)));
    panels.forEach(p => p.querySelectorAll('.compo, .compo-absente').forEach(c => { c.hidden = c.dataset.camp !== etat.camp; }));
    toolRoot.querySelectorAll('.ban-bloc').forEach(b => { b.hidden = b.dataset.camp !== etat.camp; });
  };
  toolRoot.querySelectorAll('.variante').forEach(b => b.addEventListener('click', () => { etat.camp = b.dataset.camp; montrerCamp(); }));
  tabGroup([...toolRoot.querySelectorAll('.site-tab')], i => { etat.site = i; });

  // Plan : étages (onglets) et liste des bombsites qui ouvre l'étage concerné.
  const etages = [...toolRoot.querySelectorAll('.etage-btn')];
  const choisirEtage = tabGroup(etages, i => {
    toolRoot.querySelectorAll('.plan-site').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.etage) === i)));
  });
  toolRoot.querySelectorAll('.plan-site').forEach(b => b.addEventListener('click', () => choisirEtage(Number(b.dataset.etage))));
  const sel = etages.findIndex(t => t.getAttribute('aria-selected') === 'true');
  if (sel >= 0) toolRoot.querySelectorAll('.plan-site').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.etage) === sel)));
}

/** Affiche une map (sans recharger) et met à jour l'URL, la mémoire, le sélecteur et le titre. */
function afficher(slug, { annoncer = false, notice = '' } = {}) {
  const map = maps.find(m => m.slug === slug);
  if (!map) return;
  if (etat.slug !== slug) etat.site = 0;
  etat.slug = slug;
  toolRoot.innerHTML = (notice ? `<p class="notice">${escapeHtml(notice)}</p>` : '')
    + renderMapTool(map, operators, { season, vue: etat.vue, camp: etat.camp, site: etat.site });
  bindTool();
  document.title = `${map.nom} — OLYCITY R6`;
  memoire.ecrire(slug);
  const url = new URL(location.href);
  url.searchParams.set('m', slug);
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  pickerRoot.querySelectorAll('.map-chip').forEach(a => {
    if (a.dataset.slug === slug) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
  const chip = pickerRoot.querySelector('.map-chip[aria-current="true"]');
  chip?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduit.matches ? 'auto' : 'smooth' });
  if (annoncer && statut) statut.textContent = `${map.nom} affichée`;
}

try {
  [maps, operators, season] = await Promise.all([
    loadJson('data/maps.json'), loadJson('data/operators.json'), loadJson('data/season.json')]);
  const demande = new URLSearchParams(location.search).get('m');
  const { slug, inconnue } = choisirMap(maps, demande, memoire.lire());
  pickerRoot.innerHTML = renderMapPicker(maps, slug);
  pickerRoot.addEventListener('click', ev => {
    const a = ev.target.closest('.map-chip');
    if (!a || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    afficher(a.dataset.slug, { annoncer: true });
  });
  const nom = maps.find(m => m.slug === slug)?.nom ?? slug;
  afficher(slug, { notice: inconnue ? `Map inconnue : « ${demande} ». ${nom} affichée.` : '' });
} catch {
  toolRoot.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées. Recharge la page.</p>';
}
