// Page agents.html : tableau triable et filtrable (état dans l'URL : ?tri=…&camp=…).
import { loadJson } from './data.mjs';
import { renderAgents, TRIS, FILTRES } from './render-agents.mjs';

const root = document.getElementById('agents-root');
try {
  const [operators, season, maps] = await Promise.all([
    loadJson('data/operators.json'), loadJson('data/season.json'), loadJson('data/maps.json')]);
  const q = new URLSearchParams(location.search);
  const etat = { tri: TRIS.includes(q.get('tri')) ? q.get('tri') : 'ban', camp: FILTRES.includes(q.get('camp')) ? q.get('camp') : 'tous' };
  const draw = focus => {
    root.innerHTML = renderAgents(operators, season, maps, etat);
    const url = new URL(location.href);
    url.searchParams.set('tri', etat.tri); url.searchParams.set('camp', etat.camp);
    history.replaceState(null, '', url.pathname + url.search);
    if (focus) root.querySelector(focus)?.focus();
  };
  root.addEventListener('click', ev => {
    const tri = ev.target.closest('.tri');
    const filtre = ev.target.closest('.filtre');
    if (tri) { etat.tri = tri.dataset.tri; draw(`.tri[data-tri="${etat.tri}"]`); }
    else if (filtre) { etat.camp = filtre.dataset.camp; draw(`.filtre[data-camp="${etat.camp}"]`); }
  });
  draw();
} catch {
  root.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées. Recharge la page.</p>';
}
