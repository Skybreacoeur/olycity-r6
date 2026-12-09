// Page map.html?m=<slug> : charge les données, affiche le plan par étage et le rendu de la map.
import { loadJson } from './data.mjs';
import { renderMap, legendeEtage } from './render-map.mjs';
import { escapeHtml } from './html.mjs';

const root = document.getElementById('map-root');
const slug = new URLSearchParams(location.search).get('m');

function notFound(msg) {
  root.innerHTML = `<div class="map-contenu"><p class="a-venir">${escapeHtml(msg)}</p><p><a href="index.html">Voir la liste des maps</a></p></div>`;
}

/** Onglets au clavier : flèches gauche/droite (et haut/bas), Début, Fin. */
function arrowNav(tabs, select) {
  tabs.forEach((t, i) => t.addEventListener('keydown', ev => {
    const n = tabs.length;
    const k = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[ev.key];
    if (k === undefined) return;
    const j = (k + n) % n;
    select(j); tabs[j].focus(); ev.preventDefault();
  }));
}

function setupPlan(map) {
  const etages = (map.etages ?? []).filter(e => e.image);
  if (!etages.length) return;
  const sitesDe = id => (map.sites ?? []).filter(s => s.etage === id).map(s => s.nom);
  const plan = document.createElement('section');
  plan.className = 'plan';
  plan.setAttribute('aria-labelledby', 'h-plan');
  plan.innerHTML = `<div class="plan-barre"><h2 id="h-plan">Plan</h2>
    <div class="etages" role="tablist" aria-label="Étages">${etages.map((e, i) => {
      const sites = sitesDe(e.id);
      return `<button type="button" role="tab" class="etage-btn${sites.length ? ' a-site' : ''}" id="etage-${i}" aria-controls="plan-vue" data-i="${i}" aria-selected="false" tabindex="-1">
        <span class="etage-nom">${escapeHtml(e.label)}</span>${sites.length ? `<span class="etage-sites">${sites.length > 1 ? `${sites.length} bombsites` : 'Bombsite'}</span>` : ''}</button>`;
    }).join('')}</div></div>
    <div class="plan-cadre" id="plan-vue" role="tabpanel">
      <div class="plan-img" role="img" aria-label="Plan de la map"></div>
      <p class="plan-legende" aria-live="polite"></p>
    </div>`;
  const img = plan.querySelector('.plan-img');
  const legende = plan.querySelector('.plan-legende');
  const panel = plan.querySelector('.plan-cadre');
  const tabs = [...plan.querySelectorAll('.etage-btn')];
  const show = i => {
    const e = etages[i];
    img.setAttribute('aria-label', `Plan officiel Ubisoft : ${e.label}`);
    legende.innerHTML = legendeEtage(map, e);
    panel.setAttribute('aria-labelledby', `etage-${i}`);
    img.classList.add('plan-change');
    const probe = new Image();
    probe.onload = () => { img.style.backgroundImage = `url("${e.image}")`; img.classList.remove('plan-absent', 'plan-change'); };
    probe.onerror = () => { img.style.backgroundImage = ''; img.classList.add('plan-absent'); img.classList.remove('plan-change'); };
    probe.src = e.image;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
  };
  tabs.forEach((t, i) => t.addEventListener('click', () => show(i)));
  arrowNav(tabs, show);
  // Étage affiché d'abord : le premier qui porte un bombsite, sinon le RDC.
  let first = etages.findIndex(e => sitesDe(e.id).length);
  if (first < 0) first = Math.max(0, etages.findIndex(e => e.id === 'rdc'));
  const tete = root.querySelector('.map-tete');
  if (tete) tete.after(plan); else root.prepend(plan);
  show(first);
}

/** Compos : onglets par bombsite (role=tab) et bascule Défense / Attaque (aria-pressed). */
function setupCompos() {
  const sec = root.querySelector('.compos');
  if (!sec) return;
  const tabs = [...sec.querySelectorAll('.site-tab')];
  const panels = [...sec.querySelectorAll('.site-panel')];
  const camps = [...sec.querySelectorAll('.camp-btn')];
  let camp = camps.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.camp
    ?? sec.querySelector('.compo:not([hidden])')?.dataset.camp ?? 'def';
  let site = Math.max(0, tabs.findIndex(t => t.getAttribute('aria-selected') === 'true'));
  const apply = () => {
    sec.dataset.camp = camp;
    tabs.forEach((t, i) => { t.setAttribute('aria-selected', String(i === site)); t.tabIndex = i === site ? 0 : -1; });
    panels.forEach((p, i) => {
      p.hidden = i !== site;
      p.querySelectorAll('.compo, .compo-absente').forEach(c => { c.hidden = c.dataset.camp !== camp; });
    });
    camps.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.camp === camp)));
  };
  tabs.forEach((t, i) => t.addEventListener('click', () => { site = i; apply(); }));
  arrowNav(tabs, i => { site = i; apply(); });
  camps.forEach(b => b.addEventListener('click', () => { camp = b.dataset.camp; apply(); }));
  apply();
}

try {
  const [maps, operators] = await Promise.all([loadJson('data/maps.json'), loadJson('data/operators.json')]);
  const map = maps.find(m => m.slug === slug);
  if (!map) notFound(slug ? `Map inconnue : « ${slug} ».` : 'Aucune map demandée.');
  else {
    document.title = `${map.nom} — OLYCITY R6`;
    root.innerHTML = renderMap(map, operators);
    setupPlan(map);
    setupCompos();
  }
} catch (err) {
  notFound('Les données n’ont pas pu être chargées.');
}
