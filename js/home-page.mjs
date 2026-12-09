// Page d'accueil : charge maps, saison et agents, injecte les rendus.
import { loadJson } from './data.mjs';
import { renderSeason, renderMapGrid } from './render-home.mjs';

const seasonRoot = document.getElementById('season-root');
const gridRoot = document.getElementById('maps-root');
try {
  const [season, maps, operators] = await Promise.all([
    loadJson('data/season.json'), loadJson('data/maps.json'), loadJson('data/operators.json')]);
  gridRoot.innerHTML = renderMapGrid(maps);
  seasonRoot.innerHTML = renderSeason(season, operators);
} catch {
  gridRoot.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées.</p>';
  seasonRoot.innerHTML = '';
}
