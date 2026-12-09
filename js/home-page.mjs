// Page d'accueil : charge saison et maps, injecte les rendus.
import { loadJson } from './data.mjs';
import { renderSeason, renderMapGrid } from './render-home.mjs';

const seasonRoot = document.getElementById('season-root');
const gridRoot = document.getElementById('maps-root');
try {
  const [season, maps] = await Promise.all([loadJson('data/season.json'), loadJson('data/maps.json')]);
  seasonRoot.innerHTML = renderSeason(season);
  gridRoot.innerHTML = renderMapGrid(maps);
} catch {
  seasonRoot.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées.</p>';
  gridRoot.innerHTML = '';
}
