// Page map.html?m=<slug> : charge les données, affiche le plan par étage et le rendu de la map.
import { loadJson } from './data.mjs';
import { renderMap, legendeEtage } from './render-map.mjs';
import { escapeHtml } from './html.mjs';

const root = document.getElementById('map-root');
const slug = new URLSearchParams(location.search).get('m');

function notFound(msg) {
  root.innerHTML = `<p class="a-venir">${escapeHtml(msg)}</p><p><a href="index.html">Voir la liste des maps</a></p>`;
}

function setupPlan(map) {
  const etages = (map.etages ?? []).filter(e => e.image);
  if (!etages.length) return;
  const sitesDe = id => (map.sites ?? []).filter(s => s.etage === id).map(s => s.nom);
  const plan = document.createElement('section');
  plan.className = 'plan';
  plan.setAttribute('aria-label', 'Plan par étage');
  plan.innerHTML = `<div class="etages" role="tablist" aria-label="Étages">${etages.map((e, i) => {
      const sites = sitesDe(e.id);
      return `<button type="button" role="tab" class="etage-btn" id="etage-${i}" aria-controls="plan-vue" data-i="${i}" aria-selected="false" tabindex="-1">
        <span class="etage-nom">${escapeHtml(e.label)}</span>${sites.length ? `<span class="etage-sites">${sites.map(escapeHtml).join(' · ')}</span>` : ''}</button>`;
    }).join('')}</div>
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
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', ev => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
      if (!d) return;
      const k = (i + d + tabs.length) % tabs.length;
      show(k); tabs[k].focus(); ev.preventDefault();
    });
  });
  // Étage affiché d'abord : le premier qui porte un bombsite, sinon le RDC.
  let first = etages.findIndex(e => sitesDe(e.id).length);
  if (first < 0) first = Math.max(0, etages.findIndex(e => e.id === 'rdc'));
  const tete = root.querySelector('.map-tete');
  if (tete) tete.after(plan); else root.prepend(plan);
  show(first);
}

try {
  const [maps, operators] = await Promise.all([loadJson('data/maps.json'), loadJson('data/operators.json')]);
  const map = maps.find(m => m.slug === slug);
  if (!map) notFound(slug ? `Map inconnue : « ${slug} ».` : 'Aucune map demandée.');
  else {
    document.title = `${map.nom} — OLYCITY R6`;
    root.innerHTML = `<div class="map-contenu">${renderMap(map, operators)}</div>`;
    setupPlan(map);
  }
} catch (err) {
  notFound('Les données n’ont pas pu être chargées.');
}
