// Page match.html : le round en cours en gros (téléphone posé à côté, second écran ou mini-fenêtre).
import { loadJson } from './data.mjs';
import { lireJournal } from './journal.mjs';
import { matchVide, lireMatch, actionsMatch, renderBarreMatch, renderVueMatch, renderVote } from './match.mjs';

const CLE = 'olycity-r6:match';
const barreRoot = document.getElementById('m-barre-root');
const vueRoot = document.getElementById('m-vue-root');
const voteRoot = document.getElementById('m-vote-root');
const statut = document.getElementById('statut');
const btnEveil = document.getElementById('m-eveil');
const btnPip = document.getElementById('m-pip');
// Écran allumé et mini-fenêtre vont dans la barre, à côté des boutons de round (une rangée de moins).
const outils = document.querySelector('.m-outils');

try {
  const [maps, operators, journalBrut] = await Promise.all([
    loadJson('data/maps.json'), loadJson('data/operators.json'), loadJson('data/journal.json').catch(() => null)]);
  const journal = lireJournal(journalBrut);
  let etat;
  try { etat = lireMatch(JSON.parse(localStorage.getItem(CLE) ?? 'null'), maps); } catch { etat = matchVide(maps); }
  const depuisUrl = new URLSearchParams(location.search).get('m');
  if (depuisUrl && depuisUrl !== etat.slug) etat = actionsMatch.map(etat, depuisUrl, maps);
  let pip = null;

  const mapCourante = () => maps.find(m => m.slug === etat.slug);
  const dessiner = () => {
    const map = mapCourante();
    barreRoot.innerHTML = renderBarreMatch(maps, map, etat);
    barreRoot.querySelector('.m-barre')?.append(outils);
    vueRoot.innerHTML = renderVueMatch(map, operators, journal, etat);
    voteRoot.innerHTML = renderVote(maps, journal, etat);
    if (pip) pip.document.getElementById('pip-root').innerHTML = renderVueMatch(map, operators, journal, etat, { compact: true });
    document.title = `Match : ${map.nom} — OLYCITY R6`;
    try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage indisponible */ }
  };
  const faire = (nouvel, message) => {
    const avant = etat;
    etat = nouvel;
    if (etat !== avant) { dessiner(); if (message && statut) statut.textContent = message; }
  };

  // Un seul écouteur pour la page et la mini-fenêtre.
  const auClic = ev => {
    const el = ev.target.closest('button');
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.action) faire(actionsMatch[d.action](etat), { roundSuivant: 'Round suivant', changerCamp: 'Camp changé, bans remis à zéro', nouveauMatch: 'Nouveau match' }[d.action]);
    else if (d.camp) faire(actionsMatch.camp(etat, d.camp));
    else if (d.site) faire(actionsMatch.site(etat, Number(d.site)));
    else if (d.face) faire(actionsMatch.banFace(etat, d.face), 'Bans en face mis à jour');
    else if (d.notre) faire(actionsMatch.notreBan(etat, d.notre));
    else if (d.proposer) faire(actionsMatch.proposer(etat, d.proposer));
  };
  document.addEventListener('click', auClic);
  barreRoot.addEventListener('change', ev => {
    if (ev.target.id === 'm-map') faire(actionsMatch.map(etat, ev.target.value, maps), 'Map changée, nouveau match');
  });

  // Écran toujours allumé (Wake Lock) : à redemander quand la page redevient visible.
  let verrou = null;
  const prendreVerrou = async () => {
    try {
      verrou = await navigator.wakeLock.request('screen');
      verrou.addEventListener('release', () => { if (!document.hidden) { verrou = null; majEveil(); } });
    } catch { verrou = null; }
    majEveil();
  };
  const majEveil = () => { btnEveil.setAttribute('aria-pressed', String(Boolean(verrou))); btnEveil.textContent = verrou ? 'Écran allumé : oui' : 'Garder l’écran allumé'; };
  if ('wakeLock' in navigator) {
    btnEveil.hidden = false;
    btnEveil.addEventListener('click', async () => { if (verrou) { await verrou.release(); verrou = null; majEveil(); } else prendreVerrou(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && btnEveil.getAttribute('aria-pressed') === 'true' && !verrou) prendreVerrou(); });
  }

  // Mini-fenêtre au-dessus des autres fenêtres (Document Picture-in-Picture, Chrome et Edge sur PC).
  if ('documentPictureInPicture' in window) {
    btnPip.hidden = false;
    btnPip.addEventListener('click', async () => {
      if (pip) { pip.close(); return; }
      pip = await window.documentPictureInPicture.requestWindow({ width: 380, height: 560 });
      for (const l of document.querySelectorAll('link[rel="stylesheet"]')) pip.document.head.append(l.cloneNode());
      pip.document.body.className = 'pip';
      pip.document.body.innerHTML = '<main id="pip-root"></main>';
      pip.document.addEventListener('click', auClic);
      pip.addEventListener('pagehide', () => { pip = null; btnPip.textContent = 'Mini-fenêtre'; });
      btnPip.textContent = 'Fermer la mini-fenêtre';
      dessiner();
    });
  }

  dessiner();
} catch {
  vueRoot.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées. Recharge la page.</p>';
}
