// Chargement et validation des données (navigateur et Node, sans dépendance).

/** Charge un fichier JSON : fetch dans le navigateur, lecture disque sous Node. */
export async function loadJson(path) {
  if (typeof process !== 'undefined' && process.versions?.node && !/^https?:/.test(path)) {
    const { readFile } = await import('node:fs/promises');
    const file = path.startsWith('file:') ? new URL(path) : path;
    return JSON.parse(await readFile(file, 'utf8'));
  }
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Chargement impossible : ${path} (${res.status})`);
  return res.json();
}

const filled = v => typeof v === 'string' && v.trim() !== '';
const isHttps = v => filled(v) && /^https:\/\/\S+$/.test(v);

/** Un chiffre ou un conseil doit porter sa provenance : source (+ url https + période) ou origine. */
function checkSourced(obj, where, errors, { needUrl }) {
  if (needUrl) {
    for (const k of ['source', 'periode']) {
      if (!filled(obj[k])) errors.push(`${where} : « ${k} » manquant`);
    }
    if (!isHttps(obj.url)) errors.push(`${where} : « url » https manquante`);
  }
}

function checkCompo(compo, camp, where, byId, errors) {
  if (!filled(compo.site)) errors.push(`${where} : site manquant`);
  if (!filled(compo.origine) && !filled(compo.source)) errors.push(`${where} : ni « origine » ni « source »`);
  const agents = Array.isArray(compo.agents) ? compo.agents : [];
  if (agents.length !== 5) errors.push(`${where} : ${agents.length} agents au lieu de 5`);
  const seen = new Set();
  const checkId = (id, label) => {
    const op = byId.get(id);
    if (!op) errors.push(`${where} : agent inconnu « ${id} » (${label})`);
    else if (op.camp !== camp) errors.push(`${where} : « ${id} » est du camp ${op.camp}, attendu ${camp} (${label})`);
  };
  for (const a of agents) {
    checkId(a.id, 'titulaire');
    if (seen.has(a.id)) errors.push(`${where} : agent en double « ${a.id} »`);
    seen.add(a.id);
    if (!filled(a.poste)) errors.push(`${where} : poste manquant pour « ${a.id} »`);
    if (!Array.isArray(a.alt) || a.alt.length < 1) errors.push(`${where} : « ${a.id} » sans alternative`);
    else for (const alt of a.alt) {
      checkId(alt, `alternative de ${a.id}`);
    }
  }
}

/** Renvoie la liste des erreurs (vide si les maps sont valides). */
export function validateMaps(maps, operators) {
  const errors = [];
  const byId = new Map(operators.map(o => [o.id, o]));
  const slugs = new Set();
  for (const m of maps) {
    const where = `map « ${m.slug} »`;
    if (!filled(m.slug)) { errors.push('map sans slug'); continue; }
    if (slugs.has(m.slug)) errors.push(`${where} : slug en double`);
    slugs.add(m.slug);
    for (const k of ['nom', 'nomEn']) if (!filled(m[k])) errors.push(`${where} : « ${k} » manquant`);
    if (typeof m.pro !== 'boolean') errors.push(`${where} : « pro » doit être booléen`);
    if (m.strats !== null && !isHttps(m.strats)) errors.push(`${where} : « strats » doit être une url https ou null`);

    if (m.equilibre !== null && m.equilibre !== undefined) {
      checkSourced(m.equilibre, `${where} équilibre`, errors, { needUrl: true });
      for (const k of ['atk', 'def']) {
        if (typeof m.equilibre[k] !== 'number') errors.push(`${where} équilibre : « ${k} » doit être un nombre`);
      }
    }
    for (const camp of ['atk', 'def']) {
      const bans = m.bans?.[camp] ?? [];
      for (const id of bans) {
        const op = byId.get(id);
        if (!op) errors.push(`${where} : ban inconnu « ${id} »`);
        else if (op.camp !== camp) errors.push(`${where} : ban « ${id} » du mauvais camp`);
      }
      // Un ban retire l'agent aux deux équipes : il ne peut figurer dans aucune de nos compos de la map.
      for (const id of bans) {
        for (const c of m.compos?.[camp] ?? []) for (const a of c.agents ?? []) {
          if (a.id === id) errors.push(`${where} : ban « ${id} » titulaire de la compo ${c.site}`);
          else if ((a.alt ?? []).includes(id)) errors.push(`${where} : ban « ${id} » proposé en alternative de ${a.id} (${c.site})`);
        }
      }
      if (bans.length && !filled(m.bans.origine) && !filled(m.bans.source)) {
        errors.push(`${where} : bans sans « origine » ni « source »`);
      }
      (m.compos?.[camp] ?? []).forEach((c, i) => checkCompo(c, camp, `${where} compo ${camp} #${i + 1}`, byId, errors));
    }
    (m.notes ?? []).forEach((n, i) => {
      if (!filled(n.texte)) errors.push(`${where} note #${i + 1} : texte manquant`);
      if (!filled(n.origine) && !filled(n.source)) errors.push(`${where} note #${i + 1} : ni « origine » ni « source »`);
      // Un pourcentage affiché est un chiffre mesuré : il porte sa source, son url et sa période.
      if (/\d\s*%/.test(n.texte ?? '')) checkSourced(n, `${where} note #${i + 1} (pourcentage)`, errors, { needUrl: true });
    });
  }
  return errors;
}

/** Renvoie la liste des erreurs de season.json (vide si valide). */
export function validateSeason(season, operators) {
  const errors = [];
  const byId = new Map((operators ?? []).map(o => [o.id, o]));
  if (!filled(season?.saison)) errors.push('saison manquante');
  if (!isHttps(season?.url)) errors.push('saison : « url » https manquante');
  if (!filled(season?.source)) errors.push('saison : « source » manquante');
  if (!Array.isArray(season?.changements) || !season.changements.length) errors.push('saison : aucun changement');
  else season.changements.forEach((c, i) => {
    if (!filled(c.titre) || !filled(c.texte)) errors.push(`changement #${i + 1} : titre ou texte manquant`);
  });
  for (const camp of ['atk', 'def']) {
    const b = season?.bans?.[camp];
    if (!b) { errors.push(`bans ${camp} manquants`); continue; }
    checkSourced(b, `bans ${camp}`, errors, { needUrl: true });
    if (!Array.isArray(b.taux) || !b.taux.length) errors.push(`bans ${camp} : aucun taux`);
    else b.taux.forEach(t => {
      {
      if (!filled(t.nom) || typeof t.pct !== 'number') errors.push(`bans ${camp} : entrée invalide`);
      const op = byId.get(t.id);
      if (!op) errors.push(`bans ${camp} : agent inconnu « ${t.id} »`);
      else if (op.camp !== camp) errors.push(`bans ${camp} : « ${t.id} » est du camp ${op.camp}`);
    }
    });
  }
  return errors;
}
