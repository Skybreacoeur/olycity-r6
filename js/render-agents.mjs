// Rendu de la page Agents : tableau d'outil (taux de ban officiels + présence dans nos compos), triable.
// Fonctions pures : données + état en entrée, chaîne en sortie.
import { escapeHtml as esc, safeUrl } from './html.mjs';
import { badge } from './badge.mjs';

const CAMP_LABEL = { atk: 'Attaque', def: 'Défense' };
const TOP = 8;
export const TRIS = ['ban', 'compos', 'nom'];
export const FILTRES = ['tous', 'atk', 'def'];

/** Agents les plus présents dans les compos d'un camp (compos où l'agent est titulaire). */
export function topOperators(operators, maps, camp, limit = TOP) {
  const nom = id => (operators ?? []).find(o => o.id === id)?.nom ?? id;
  const stats = new Map();
  for (const m of maps ?? []) {
    for (const compo of m.compos?.[camp] ?? []) {
      for (const a of compo.agents ?? []) {
        const s = stats.get(a.id) ?? { id: a.id, nom: nom(a.id), count: 0, maps: [] };
        s.count += 1;
        if (!s.maps.some(x => x.slug === m.slug)) s.maps.push({ slug: m.slug, nom: m.nom });
        stats.set(a.id, s);
      }
    }
  }
  return [...stats.values()]
    .sort((x, y) => y.count - x.count || x.nom.localeCompare(y.nom, 'fr'))
    .slice(0, limit);
}

/** Lignes du tableau : agents ayant un taux de ban officiel (top 10 Ubisoft) ou une place de titulaire dans nos compos.
 *  Hors top 10 : pas de taux (null), jamais de valeur d'une saison plus ancienne. */
export function agentRows(operators, season, maps) {
  const rows = new Map();
  const ligne = (id, camp) => {
    if (!rows.has(id)) {
      const op = (operators ?? []).find(o => o.id === id);
      rows.set(id, { id, nom: op?.nom ?? id, camp: op?.camp ?? camp, ban: null, compos: 0, bannisPar: 0, maps: [] });
    }
    return rows.get(id);
  };
  for (const camp of ['atk', 'def']) {
    for (const t of season?.bans?.[camp]?.taux ?? []) {
      const r = ligne(t.id, camp);
      if (typeof t.pct === 'number') r.ban = t.pct;
      if (t.nom) r.nom = t.nom;
    }
    for (const t of topOperators(operators, maps, camp, Infinity)) {
      const r = ligne(t.id, camp);
      r.compos = t.count;
      r.maps = t.maps;
    }
  }
  for (const m of maps ?? []) for (const camp of ['atk', 'def']) for (const id of m.bans?.[camp] ?? []) ligne(id, camp).bannisPar += 1;
  return [...rows.values()];
}

/** Tri : ban (décroissant, sans taux en fin), compos (décroissant), nom (alphabétique). */
export function trierLignes(rows, tri = 'ban') {
  const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr');
  const cmp = {
    ban: (a, b) => (b.ban ?? -1) - (a.ban ?? -1) || b.compos - a.compos || parNom(a, b),
    compos: (a, b) => b.compos - a.compos || (b.ban ?? -1) - (a.ban ?? -1) || parNom(a, b),
    nom: parNom,
  }[tri] ?? ((a, b) => 0);
  return [...rows].sort(cmp);
}

function link(url, label) {
  const u = safeUrl(url);
  return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : esc(label);
}

function provBans(season) {
  const b = season?.bans ?? {};
  const uniques = [];
  for (const c of ['atk', 'def']) if (b[c] && !uniques.some(u => u.url === b[c].url && u.periode === b[c].periode)) uniques.push(b[c]);
  return uniques.map(x => `<span class="src">${link(x.url, x.source ?? 'Source')}</span> <span class="periode">· ${esc(x.periode)}</span>`).join(' ; ');
}

/** Page Agents : filtres de camp, tableau triable (ban %, compos OLYCITY, maps), sources. */
export function renderAgents(operators, season, maps, { tri = 'ban', camp = 'tous' } = {}) {
  const t = TRIS.includes(tri) ? tri : 'ban';
  const f = FILTRES.includes(camp) ? camp : 'tous';
  const rows = trierLignes(agentRows(operators, season, maps).filter(r => f === 'tous' || r.camp === f), t);
  const th = (key, label, cls = '') => `<th scope="col" class="${cls}"${key === t ? ` aria-sort="${key === 'nom' ? 'ascending' : 'descending'}"` : ''}><button type="button" class="tri" data-tri="${key}">${label}<span class="tri-fleche" aria-hidden="true">${key === t ? (key === 'nom' ? '▲' : '▼') : ''}</span></button></th>`;
  const corps = rows.map(r => {
    const pct = r.ban === null ? null : Math.max(0, Math.min(100, Number(r.ban) || 0));
    const mapsTxt = r.maps.map(m => /^[\w-]+$/.test(m.slug) ? `<a href="index.html?m=${esc(m.slug)}">${esc(m.nom)}</a>` : esc(m.nom)).join(', ');
    return `<tr data-camp="${esc(r.camp)}">
      <th scope="row" class="col-agent">${badge(operators, r.id, { size: 40 })}<span class="agent-txt"><span class="agent-nom">${esc(r.nom)}</span><span class="camp-label" data-camp="${esc(r.camp)}">${CAMP_LABEL[r.camp] ?? esc(r.camp)}</span></span></th>
      <td class="col-ban">${pct === null ? '<span class="vide" title="Hors du top 10 publié par Ubisoft" aria-label="Hors top 10">—</span>'
        : `<span class="ban-cell"><span class="ban-piste" aria-hidden="true"><span class="ban-barre" style="width:${pct}%"></span></span><span class="ban-pct num">${esc(r.ban)} %</span></span>`}</td>
      <td class="col-compos num">${r.compos ? esc(r.compos) : '<span class="vide">0</span>'}${r.bannisPar ? `<span class="ban-olycity">banni sur ${esc(r.bannisPar)} map${r.bannisPar > 1 ? 's' : ''}</span>` : ''}</td>
      <td class="col-maps">${mapsTxt || '<span class="vide">—</span>'}</td></tr>`;
  }).join('');
  const filtres = FILTRES.map(c => `<button type="button" class="filtre" data-camp="${c}" aria-pressed="${c === f}">${c === 'tous' ? 'Tous' : CAMP_LABEL[c]}</button>`).join('');
  return `<header class="page-tete"><h1>Agents</h1><p class="page-sous">${esc(season?.saison ?? '')} · ${rows.length} agent${rows.length > 1 ? 's' : ''} avec données</p></header>
    <div class="outil-barre"><div class="filtres" role="group" aria-label="Camp">${filtres}</div></div>
    <div class="table-zone"><table class="outil-table">
      <caption class="sr-only">Agents : taux de ban officiel, nombre de compos OLYCITY où l'agent est titulaire, maps concernées</caption>
      <thead><tr>${th('nom', 'Agent', 'col-agent')}${th('ban', 'Ban %', 'col-ban')}${th('compos', 'Compos', 'col-compos')}<th scope="col" class="col-maps">Maps</th></tr></thead>
      <tbody>${corps}</tbody></table></div>
    <div class="sources"><p class="prov"><strong>Ban %</strong> : ${provBans(season)} (saison précédente). Ubisoft ne publie que le top 10 par camp : « — » = hors top 10.</p>
      <p class="prov"><strong>Compos</strong> : nos compos où l'agent est titulaire. <span class="tag-olycity">Choix OLYCITY</span></p></div>`;
}
