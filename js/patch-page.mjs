// Page patch.html : changements de la saison.
import { loadJson } from './data.mjs';
import { renderPatch } from './render-patch.mjs';

const root = document.getElementById('patch-root');
try {
  const [season, operators, maps] = await Promise.all([
    loadJson('data/season.json'), loadJson('data/operators.json'), loadJson('data/maps.json')]);
  root.innerHTML = renderPatch(season, operators, maps);
} catch {
  root.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées. Recharge la page.</p>';
}
