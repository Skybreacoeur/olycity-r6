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

/** Agents les plus bannis en classé (Ubisoft, Designer's Notes Y11S4, données Y11S3.3 · classé PC Platine+ :
 *  Mira 87 %, Solid Snake 53 %, Kaid 52 %, Ace 43 %) : titulaires, ils doivent avoir au moins 2 remplaçants. */
export const TRES_BANNIS = ['mira', 'solidsnake', 'kaid', 'ace'];
/** Nombre maximal de bans conseillés par camp et par map (ordre de priorité). */
export const MAX_BANS = 3;
/** Conseils de round par taille de groupe : clés autorisées et longueur maximale. */
export const CONSEIL_CLES = ['2', '3', '5'];
export const CONSEIL_MAX = 160;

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
    else {
      for (const alt of a.alt) checkId(alt, `alternative de ${a.id}`);
      if (new Set(a.alt).size !== a.alt.length) errors.push(`${where} : alternative en double pour « ${a.id} »`);
      if (a.alt.includes(a.id)) errors.push(`${where} : « ${a.id} » en alternative de lui-même`);
      if (TRES_BANNIS.includes(a.id) && a.alt.length < 2) errors.push(`${where} : « ${a.id} » très banni, 2 remplaçants attendus`);
    }
  }
  // À 2 ou 3 joueurs : ordre de pick des 5 titulaires (jugement OLYCITY).
  const prio = compo.priorite;
  const ids = agents.map(a => a.id);
  if (!Array.isArray(prio) || prio.length !== ids.length || new Set(prio).size !== prio.length
    || !prio.every(id => ids.includes(id))) {
    errors.push(`${where} : « priorite » doit être une permutation exacte des 5 titulaires`);
  } else if (compo.origine !== 'OLYCITY') errors.push(`${where} : « priorite » est un choix OLYCITY (origine attendue)`);
  // Conseils de round (facultatifs), affichés cumulés : ligne 2 (nos 2 premiers picks), ligne 3 (+ le 3e),
  // ligne 5 (+ les 4e et 5e). Clés 2 / 3 / 5 seulement, une ligne courte chacune.
  if (compo.conseils !== undefined) {
    const cs = compo.conseils;
    if (!cs || typeof cs !== 'object' || Array.isArray(cs)) errors.push(`${where} : « conseils » doit être un objet { 2, 3, 5 }`);
    else for (const [k, v] of Object.entries(cs)) {
      if (!CONSEIL_CLES.includes(k)) errors.push(`${where} : clé de conseil « ${k} » invalide (2, 3 ou 5)`);
      if (typeof v !== 'string') errors.push(`${where} : conseil « ${k} » doit être une chaîne`);
      else {
        if (v.length > CONSEIL_MAX) errors.push(`${where} : conseil « ${k} » trop long (${v.length} > ${CONSEIL_MAX})`);
        // Un conseil ne nomme que des agents de notre camp joués à cette taille de groupe (priorite[0..N-1]).
        if (CONSEIL_CLES.includes(k) && Array.isArray(prio)) {
          const permis = prio.slice(0, Number(k));
          for (const op of byId.values()) {
            if (op.camp === camp && !permis.includes(op.id) && nommeDans(v, op.nom)) {
              errors.push(`${where} : conseil « ${k} » nomme ${op.nom}, hors de nos ${k} premiers picks`);
            }
          }
        }
      }
    }
  }
}

/** Le texte nomme-t-il l'agent ? Nom complet ou dernier mot (« Snake » pour Solid Snake), mot entier, casse exacte. */
function nommeDans(texte, nom) {
  if (!filled(nom)) return false;
  const formes = new Set([nom, nom.split(' ').at(-1)]);
  return [...formes].some(f => new RegExp(`(^|[^\\p{L}\\p{N}])${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(texte));
}

/** Bombsites des compos absents de la liste des bombsites de la map (sites[].nom), si elle est renseignée. */
function sitesInconnus(m) {
  const noms = new Set((m.sites ?? []).map(s => s.nom));
  if (!noms.size) return [];
  return ['atk', 'def'].flatMap(c => (m.compos?.[c] ?? []).map(co => co.site)).filter(s => filled(s) && !noms.has(s));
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
      // Siege X : bans.atk = les attaquants qu'on bannit quand on défend, bans.def = les défenseurs
      // qu'on bannit quand on attaque (1 par round, cumulés jusqu'au changement de côté).
      // Un ban ne vise que l'équipe adverse : il peut viser un agent de nos propres compos.
      const brut = m.bans?.[camp] ?? [];
      if (!Array.isArray(brut)) errors.push(`${where} : bans ${camp} doit être une liste`);
      const bans = Array.isArray(brut) ? brut : [];
      if (bans.length > MAX_BANS) errors.push(`${where} : ${bans.length} bans ${camp}, ${MAX_BANS} au plus`);
      if (new Set(bans).size !== bans.length) errors.push(`${where} : ban ${camp} en double`);
      for (const id of bans) {
        const op = byId.get(id);
        if (!op) errors.push(`${where} : ban inconnu « ${id} »`);
        else if (op.camp !== camp) errors.push(`${where} : ban « ${id} » du mauvais camp`);
      }
      if (bans.length && !filled(m.bans.origine) && !filled(m.bans.source)) {
        errors.push(`${where} : bans sans « origine » ni « source »`);
      }
      (m.compos?.[camp] ?? []).forEach((c, i) => checkCompo(c, camp, `${where} compo ${camp} #${i + 1}`, byId, errors));
    }
    for (const s of new Set(sitesInconnus(m))) errors.push(`${where} : compo sur « ${s} », absent des bombsites de la map`);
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
    if (c.url !== undefined && (!isHttps(c.url) || !filled(c.source))) errors.push(`changement #${i + 1} : « url » https et « source » vont ensemble`);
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
