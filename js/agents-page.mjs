// Page agents.html : charge les données et injecte le rendu.
import { loadJson } from './data.mjs';
import { renderAgents } from './render-agents.mjs';

const root = document.getElementById('agents-root');
try {
  const [operators, season, maps] = await Promise.all([
    loadJson('data/operators.json'), loadJson('data/season.json'), loadJson('data/maps.json')]);
  root.innerHTML = renderAgents(operators, season, maps);
} catch {
  root.innerHTML = '<p class="a-venir">Les données n’ont pas pu être chargées.</p>';
}
