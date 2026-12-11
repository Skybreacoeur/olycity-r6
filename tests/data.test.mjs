import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson, validateMaps, validateSeason, TRES_BANNIS } from '../js/data.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const operators = await loadJson(dir + 'operators.json');
const maps = await loadJson(dir + 'maps.json');
const season = await loadJson(dir + 'season.json');

const POOL = ['bank', 'border', 'calypso-casino', 'chalet', 'clubhouse', 'coastline', 'consulate',
  'fortress', 'kafe', 'kanal', 'lair', 'nighthavenlabs', 'oregon', 'outback', 'villa'];
const PRO = ['bank', 'border', 'chalet', 'clubhouse', 'villa', 'fortress', 'kafe', 'lair', 'nighthavenlabs'];

test('le pool classé Y11S4 contient exactement les 15 maps', () => {
  assert.deepEqual(maps.map(m => m.slug).sort(), [...POOL].sort());
  assert.deepEqual(maps.filter(m => m.pro).map(m => m.slug).sort(), [...PRO].sort());
  assert.equal(maps.filter(m => m.pro === true).length, 9);
});

test('les données du dépôt passent la validation', () => {
  assert.deepEqual(validateMaps(maps, operators), []);
  assert.deepEqual(validateSeason(season, operators), []);
});

test('operators.json : ids uniques en ASCII minuscule, camp valide', () => {
  const ids = operators.map(o => o.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const o of operators) {
    assert.match(o.id, /^[a-z0-9]+$/);
    assert.ok(['atk', 'def'].includes(o.camp), o.id);
    assert.ok(o.nom && o.role, o.id);
  }
});

test('strats : lien #id ou null', () => {
  for (const m of maps) {
    assert.ok(m.strats === null || /^https:\/\/strats\.olycity\.fr\/#[a-z]+$/.test(m.strats), m.slug);
  }
  assert.equal(maps.find(m => m.slug === 'calypso-casino').strats, null);
});

// Jeu minimal pour exercer le validateur
const ops = [
  ...['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map(id => ({ id, nom: id, camp: 'atk', role: 'r', icone: '' })),
  ...['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].map(id => ({ id, nom: id, camp: 'def', role: 'r', icone: '' })),
];
const agent = (id, alt) => ({ id, poste: 'p', alt: [alt] });
const goodDef = () => ({
  site: 'S', origine: 'OLYCITY',
  agents: [agent('d1', 'd6'), agent('d2', 'd6'), agent('d3', 'd6'), agent('d4', 'd6'), agent('d5', 'd1')],
  priorite: ['d3', 'd1', 'd2', 'd5', 'd4'],
});
const mini = compo => [{
  slug: 'x', nom: 'X', nomEn: 'X', pro: false, etages: [], equilibre: null, sites: [],
  bans: { atk: [], def: [] }, compos: { def: [compo], atk: [] }, notes: [], strats: null,
}];

test('chaque compo a 5 agents distincts du bon camp, chacun avec une alternative', () => {
  assert.deepEqual(validateMaps(mini(goodDef()), ops), []);
  const dup = goodDef(); dup.agents[1].id = 'd1';
  assert.ok(validateMaps(mini(dup), ops).length > 0, 'doublon');
  const four = goodDef(); four.agents.pop();
  assert.ok(validateMaps(mini(four), ops).length > 0, '4 agents');
  const noAlt = goodDef(); noAlt.agents[0].alt = [];
  assert.ok(validateMaps(mini(noAlt), ops).length > 0, 'sans alternative');
  const noSrc = goodDef(); delete noSrc.origine;
  assert.ok(validateMaps(mini(noSrc), ops).length > 0, 'sans origine ni source');
});

test('priorite : permutation exacte des 5 titulaires ; choix OLYCITY', () => {
  assert.deepEqual(validateMaps(mini(goodDef()), ops), []);
  const cas = {
    'sans priorite': c => { delete c.priorite; },
    '4 ids': c => { c.priorite.pop(); },
    '6 ids': c => { c.priorite.push('d6'); },
    'doublon': c => { c.priorite[1] = 'd3'; },
    'remplaçant au lieu d’un titulaire': c => { c.priorite[4] = 'd6'; },
    'origine non OLYCITY': c => { c.origine = 'Gemi'; },
  };
  for (const [nom, casser] of Object.entries(cas)) {
    const c = goodDef(); casser(c);
    assert.ok(validateMaps(mini(c), ops).some(e => /priorite/.test(e)), nom);
  }
});

test('conseils : facultatifs, clés 2 / 3 / 5 seulement, chaînes (vides permises) de 160 caractères au plus', () => {
  const avec = conseils => ({ ...goodDef(), conseils });
  assert.deepEqual(validateMaps(mini(goodDef()), ops), [], 'sans conseils');
  assert.deepEqual(validateMaps(mini(avec({ 2: 'Bandit au coffre.', 3: '', 5: 'x'.repeat(160) })), ops), []);
  assert.deepEqual(validateMaps(mini(avec({ 3: 'Seulement à 3.' })), ops), [], 'clés partielles');
  const cas = {
    'clé 4': { 4: 'non' },
    'clé texte': { duo: 'non' },
    'nombre': { 2: 12 },
    'null': { 2: null },
    '161 caractères': { 5: 'x'.repeat(161) },
  };
  for (const [nom, cs] of Object.entries(cas)) assert.ok(validateMaps(mini(avec(cs)), ops).some(e => /conseil/.test(e)), nom);
  for (const cs of [null, 'texte', ['a']]) assert.ok(validateMaps(mini(avec(cs)), ops).some(e => /conseils/.test(e)), String(cs));
});

test('conseils : chaque ligne ne nomme que nos N premiers picks (2 → priorite[0..1], 3 → [0..2], 5 → les 5)', () => {
  const avec = conseils => ({ ...goodDef(), conseils }); // priorite d3, d1, d2, d5, d4
  assert.deepEqual(validateMaps(mini(avec({ 2: 'd3 ancre, d1 tient.', 3: 'd2 roam.', 5: 'd5 et d4 tiennent.' })), ops), []);
  const hors = (cs, nom) => validateMaps(mini(avec(cs)), ops).filter(e => new RegExp(`nomme ${nom}, hors`).test(e));
  assert.equal(hors({ 2: 'd2 ancre.' }, 'd2').length, 1, '3e pick dans la ligne 2');
  assert.equal(hors({ 3: 'd5 roam.' }, 'd5').length, 1, '4e pick dans la ligne 3');
  assert.deepEqual(hors({ 5: 'd6 roam.' }, 'd6').length, 1, 'remplaçant hors titulaires');
  assert.deepEqual(validateMaps(mini(avec({ 2: 'a1 entre par là.' })), ops), [], 'un agent adverse peut être cité');
  assert.deepEqual(validateMaps(mini(avec({ 2: 'xd2, d2x : pas des noms.' })), ops), [], 'mot entier seulement');
  const snake = [...ops, { id: 'solidsnake', nom: 'Solid Snake', camp: 'def', role: 'r', icone: '' }];
  assert.ok(validateMaps(mini(avec({ 2: 'Snake tient.' })), snake).some(e => /nomme Solid Snake/.test(e)), 'forme courte « Snake »');
});

test('compos : chaque bombsite de compo existe dans sites[].nom quand la map liste ses bombsites', () => {
  const avecSites = (noms, compo = goodDef()) => mini(compo).map(m => ({ ...m, sites: noms.map(nom => ({ nom, etage: 'rdc' })) }));
  assert.deepEqual(validateMaps(avecSites(['S']), ops), []);
  assert.deepEqual(validateMaps(mini(goodDef()), ops), [], 'sites non renseignés : pas de contrôle');
  assert.ok(validateMaps(avecSites(['Autre']), ops).some(e => /compo sur « S », absent des bombsites/.test(e)));
});

test('données : chaque compo a sa priorite, plus de phrase randoms ; défense = anti-brèche d’abord, attaque = ouverture d’abord', () => {
  let n = 0;
  for (const m of maps) for (const camp of ['def', 'atk']) for (const c of m.compos[camp]) {
    n++;
    const poste = id => c.agents.find(a => a.id === id).poste;
    const premier = camp === 'def' ? 'Anti-brèche' : 'Ouverture';
    if (c.agents.some(a => a.poste === premier)) assert.equal(poste(c.priorite[0]), premier, `${m.slug} ${camp} ${c.site}`);
    if (camp === 'atk' && c.agents.some(a => a.poste === 'Soutien brèche')) assert.equal(poste(c.priorite[1]), 'Soutien brèche', `${m.slug} ${c.site}`);
    assert.ok(!('randoms' in c), `${m.slug} ${camp} ${c.site} : champ « randoms » retiré`);
  }
  assert.equal(n, 96);
});

test('tout chiffre a sa source, son url et sa période', () => {
  const m = mini(goodDef());
  m[0].equilibre = { atk: 48, def: 52, source: 'S', url: 'https://exemple.fr', periode: 'Y11S3' };
  assert.deepEqual(validateMaps(m, ops), []);
  for (const champ of ['source', 'url', 'periode']) {
    const bad = structuredClone(m); bad[0].equilibre[champ] = '';
    assert.ok(validateMaps(bad, ops).length > 0, champ);
  }
  const http = structuredClone(m); http[0].equilibre.url = 'http://exemple.fr';
  assert.ok(validateMaps(http, ops).length > 0, 'url non https');
  const s = structuredClone(season); s.bans.atk.periode = '';
  assert.ok(validateSeason(s, operators).length > 0, 'ban sans période');
  const s2 = structuredClone(season); delete s2.bans.def.url;
  assert.ok(validateSeason(s2, operators).length > 0, 'ban sans url');
});

test('validateMaps signale un agent inconnu et un agent du mauvais camp', () => {
  const unknown = goodDef(); unknown.agents[0].id = 'zz';
  assert.ok(validateMaps(mini(unknown), ops).some(e => e.includes('zz')));
  const wrong = goodDef(); wrong.agents[0].id = 'a1';
  assert.ok(validateMaps(mini(wrong), ops).some(e => e.includes('a1')));
  const wrongAlt = goodDef(); wrongAlt.agents[0].alt = ['a2'];
  assert.ok(validateMaps(mini(wrongAlt), ops).some(e => e.includes('a2')));
});

test('validateSeason signale un id de ban inconnu ou du mauvais camp', () => {
  const unknown = structuredClone(season); unknown.bans.atk.taux[0].id = 'zz';
  assert.ok(validateSeason(unknown, operators).some(e => e.includes('zz')));
  const wrong = structuredClone(season); wrong.bans.def.taux[0].id = 'ace';
  assert.ok(validateSeason(wrong, operators).some(e => e.includes('ace')));
});

test('chaque étage pointe vers un plan existant de moins de 250 Ko', async () => {
  const { validatePlans } = await import('../js/data-node.mjs');
  const root = new URL('../', import.meta.url);
  assert.deepEqual(validatePlans(maps, root), []);
  const bad = structuredClone(maps.slice(0, 1));
  bad[0].etages = [{ id: 'rdc', label: 'RDC', image: 'assets/plans/absent.webp' }];
  assert.ok(validatePlans(bad, root).some(e => e.includes('introuvable')));
});

test('les maps avec données Gemi ont équilibre et compos dans les deux camps', () => {
  const GEMI = ['bank', 'border', 'chalet', 'clubhouse', 'coastline', 'consulate', 'fortress', 'kafe',
    'lair', 'nighthavenlabs', 'oregon', 'villa'];
  for (const slug of GEMI) {
    const m = maps.find(x => x.slug === slug);
    assert.ok(m.equilibre, `${slug} : équilibre`);
    assert.equal(m.equilibre.atk + m.equilibre.def, 100, `${slug} : équilibre = 100`);
    assert.ok(m.compos.def.length >= 2 && m.compos.atk.length >= 2, `${slug} : compos`);
    const noms = new Set(m.sites.map(s => s.nom));
    const etages = new Set(m.etages.map(e => e.id));
    for (const s of m.sites) assert.ok(etages.has(s.etage), `${slug} : étage ${s.etage}`);
    for (const c of [...m.compos.def, ...m.compos.atk]) assert.ok(noms.has(c.site), `${slug} : site ${c.site}`);
    assert.ok(m.bans.atk.length === 3 && m.bans.def.length === 3, `${slug} : 3 bans par camp`);
    assert.equal(m.bans.origine, 'OLYCITY', `${slug} : bans choisis par OLYCITY`);
    assert.ok(m.notes.length >= 1 && m.notes.length <= 3, `${slug} : notes courtes (1 à 3)`);
    assert.ok(m.notes.some(n => /R6S Gemi Tactics/.test(n.texte)), `${slug} : source des compos dite`);
  }
  // Canal, Outback, Casino Calypso : pas de Gemi (« Coming Soon ») → compos d'autres sources ou choix
  // OLYCITY (passe maps3, 2026-12-09), une compo par bombsite et par camp, confiance dite dans les notes.
  for (const slug of ['kanal', 'outback', 'calypso-casino']) {
    const m = maps.find(x => x.slug === slug);
    assert.equal(m.equilibre, null, `${slug} : pas d'équilibre sans source datée`);
    assert.equal(m.sites.length, 4, `${slug} : 4 bombsites`);
    const etages = new Set(m.etages.map(e => e.id));
    for (const s of m.sites) assert.ok(etages.has(s.etage), `${slug} : étage ${s.etage}`);
    for (const camp of ['def', 'atk']) {
      assert.deepEqual(m.compos[camp].map(c => c.site), m.sites.map(s => s.nom), `${slug} ${camp} : une compo par bombsite`);
      for (const c of m.compos[camp]) if (c.source) assert.ok(c.url && c.periode, `${slug} ${camp} : compo sourcée datée`);
    }
    assert.ok(m.bans.atk.length === 3 && m.bans.def.length === 3, `${slug} : 3 bans par camp`);
    assert.equal(m.bans.origine, 'OLYCITY', `${slug} : bans choisis par OLYCITY`);
    assert.ok(m.notes.some(n => /Confiance (faible|moyenne)/.test(n.texte)), `${slug} : confiance dite`);
  }
  const bank = maps.find(x => x.slug === 'bank');
  assert.ok(bank.notes.some(n => n.texte.includes('Alley Access')), 'banque : entrée Alley Access');
});

test('une note avec un pourcentage porte source, url et période', () => {
  const m = mini(goodDef());
  m[0].notes = [{ texte: 'Mira bannie à 89 % en Y11S3.1', origine: 'OLYCITY' }];
  assert.ok(validateMaps(m, ops).some(e => e.includes('pourcentage')), 'origine seule refusée');
  m[0].notes[0] = { ...m[0].notes[0], source: 'Ubisoft', url: 'https://exemple.fr', periode: 'Y11S3.1' };
  assert.deepEqual(validateMaps(m, ops), []);
  for (const map of maps) for (const n of map.notes) {
    if (/\d\s*%/.test(n.texte)) assert.ok(n.source && n.url && n.periode, `${map.slug} : ${n.texte}`);
  }
  // Les taux de ban sont affichés dans le bloc BANS (sourcés) : plus de note qui les répète.
  assert.ok(!maps.flatMap(x => x.notes).some(n => /89 %|50 %/.test(n.texte)), 'pas de taux de ban répété en note');
});

test('les remplaçants de Mira sont des ancres (Maestro, Warden, Smoke) ; plus de Doc (refonte Y11S4 sans données)', () => {
  for (const map of maps) for (const c of map.compos.def) for (const a of c.agents) {
    if (a.id === 'mira') for (const alt of a.alt) assert.ok(['maestro', 'warden', 'smoke'].includes(alt), `${map.slug} : ${alt}`);
  }
});

test('bans Siege X : on bannit le camp adverse, donc un ban peut viser un agent de nos propres compos', () => {
  const avec = bans => { const m = mini(goodDef()); m[0].bans = { ...bans, origine: 'OLYCITY' }; return m; };
  assert.deepEqual(validateMaps(avec({ atk: [], def: ['d5'] }), ops), [], 'ban défense (quand on attaque) même si titulaire de notre compo défense');
  assert.deepEqual(validateMaps(avec({ atk: [], def: ['d6'] }), ops), [], 'ban défense même si remplaçant de notre compo');
  assert.ok(validateMaps(avec({ atk: ['d5'], def: [] }), ops).some(e => e.includes('mauvais camp')), 'un défenseur ne se bannit pas côté attaquants (bans.atk = attaquants)');
  assert.ok(validateMaps(avec({ atk: [], def: ['a1'] }), ops).some(e => e.includes('mauvais camp')), 'un attaquant ne se bannit pas côté défenseurs');
  assert.deepEqual(validateMaps(avec({ atk: ['a1', 'a2', 'a3'], def: ['d1', 'd2', 'd3'] }), ops), [], '3 bans par camp : accepté');
  assert.ok(validateMaps(avec({ atk: ['a1', 'a2', 'a3', 'a4'], def: [] }), ops).some(e => e.includes('au plus')), '4 bans refusés');
  assert.ok(validateMaps(avec({ atk: ['a1', 'a1'], def: [] }), ops).some(e => e.includes('double')), 'ban en double refusé');
  assert.ok(validateMaps(avec({ atk: 'a1', def: [] }), ops).some(e => e.includes('liste')), 'bans hors liste refusés');
  const sansOrigine = mini(goodDef()); sansOrigine[0].bans = { atk: ['a1'], def: [] };
  assert.ok(validateMaps(sansOrigine, ops).some(e => e.includes('origine')), 'bans sans origine ni source');
  // Données réelles : 3 bans distincts par camp, et nos bans figurent bien parfois dans nos compos.
  let dansNosCompos = 0;
  for (const m of maps) for (const camp of ['atk', 'def']) {
    const b = m.bans[camp];
    assert.ok(b.length <= 3 && new Set(b).size === b.length, `${m.slug} ${camp}`);
    for (const id of b) if (m.compos[camp].some(c => c.agents.some(a => a.id === id))) dansNosCompos += 1;
  }
  assert.ok(dansNosCompos > 0, 'plus aucune règle « ban absent de nos compos »');
});

test('agents très bannis (Mira, Solid Snake, Kaid, Ace) : 2 remplaçants ; remplaçants distincts', () => {
  assert.deepEqual([...TRES_BANNIS].sort(), ['ace', 'kaid', 'mira', 'solidsnake']);
  const tres = { site: 'S', origine: 'OLYCITY', agents: [
    { id: 'mira', poste: 'Ancre', alt: ['maestro'] }, agent('d2', 'd6'), agent('d3', 'd6'), agent('d4', 'd6'), agent('d5', 'd1')],
    priorite: ['mira', 'd2', 'd3', 'd4', 'd5'] };
  const opsMira = [...ops, { id: 'mira', nom: 'Mira', camp: 'def', role: 'r' }, { id: 'maestro', nom: 'Maestro', camp: 'def', role: 'r' }, { id: 'doc', nom: 'Doc', camp: 'def', role: 'r' }];
  assert.ok(validateMaps(mini(tres), opsMira).some(e => e.includes('2 remplaçants')), 'Mira avec 1 seul remplaçant');
  tres.agents[0].alt = ['maestro', 'doc'];
  assert.deepEqual(validateMaps(mini(tres), opsMira), []);
  tres.agents[0].alt = ['maestro', 'maestro'];
  assert.ok(validateMaps(mini(tres), opsMira).some(e => e.includes('double')), 'remplaçant en double');
  for (const m of maps) for (const camp of ['atk', 'def']) for (const c of m.compos[camp]) for (const a of c.agents) {
    if (TRES_BANNIS.includes(a.id)) assert.ok(a.alt.length >= 2, `${m.slug} ${c.site} : ${a.id}`);
    for (const alt of a.alt) assert.ok(!c.agents.some(x => x.id === alt), `${m.slug} ${c.site} : remplaçant ${alt} déjà titulaire`);
  }
});

test('notes : plus aucune trace de l’ancienne règle « on ne bannit pas nos titulaires »', () => {
  for (const m of maps) for (const n of m.notes) {
    assert.doesNotMatch(n.texte, /on ne (le|la|les) bannit pas|absente? de nos compos|n'est (dans aucune|pas dans) (de )?nos compos|n'utilisent pas/i, `${m.slug} : ${n.texte}`);
  }
});

test('étages des bombsites conformes à R6S Gemi Tactics recoupé avec Fandom et SiegeGG (1F = rdc, 2F = 1, 3F = 2, Basement = ss)', () => {
  // Étage relevé chez Gemi (gemi-maps.jsonl, 2026-12-09), converti avec la table du registre ;
  // noms et étage de Border Ventilation corrigés d'après le recoupement Fandom / SiegeGG (sites-check.md, 2026-12-10).
  const ATTENDU = {
    bank: { 'Bureau du PDG / Salon de direction': '1', 'Espace ouvert / Salle du personnel': 'rdc', 'Casiers / Vidéosurveillance': 'ss' },
    border: { "Casiers de l'armurerie / Archives": '1', 'Ventilation / Atelier': 'rdc', 'Toilettes / Guichets': 'rdc' },
    chalet: { 'Chambre principale / Bureau': '1', 'Bar / Salle de jeux': 'rdc', 'Motoneiges / Cave à vin': 'ss' },
    clubhouse: { 'Chambre / Salle de sport': '1', "Vidéosurveillance / Salle de l'argent": '1', 'Armurerie / Église': 'ss' },
    coastline: { 'Narguilé / Billard': '1', 'Penthouse / Cinéma': '1', 'Cuisine / Service': 'rdc' },
    consulate: { 'Salle de réunion / Bureau du consul': '1', 'Hall / Piano': 'rdc', 'Garage / Cafétéria': 'ss' },
    fortress: { 'Bureau du commandant / Salle de bains': '1', 'Dortoir / Salle de jeux': '1', "Salle d'attente / Cafétéria": 'rdc' },
    kafe: { 'Bar / Salon cocktail': '2', 'Cheminée / Salle de lecture': '1', 'Service / Cuisine': 'rdc' },
    lair: { 'Contrôle principal / Salle R6': '1', 'Dortoir / Briefing': 'rdc', 'Décontamination / Sécurité': 'ss' },
    nighthavenlabs: { 'Commandement / Serveurs': '1', 'Cuisine / Cafétéria': 'rdc', 'Assemblage / Cuve': 'ss' },
    oregon: { 'Dortoirs / Chambre des enfants': '1', 'Cuisine / Salle à manger': 'rdc', 'Buanderie / Réserve': 'ss' },
    villa: { 'Aviateur / Salle de jeux': '1', 'Trophées / Statues': '1', "Réserve d'art / Ancien bureau": 'ss' },
  };
  for (const [slug, sites] of Object.entries(ATTENDU)) {
    const m = maps.find(x => x.slug === slug);
    assert.deepEqual(Object.fromEntries(m.sites.map(s => [s.nom, s.etage])), sites, slug);
  }
});

test('visuels Ubisoft : badge WebP pour chaque agent, visuel ≤ 300 Ko et vignette pour chaque map', async () => {
  const { statSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  for (const o of operators) {
    assert.equal(o.icone, `assets/agents/${o.id}.webp`, o.id);
    assert.ok(statSync(new URL(o.icone, root)).size > 0, o.icone);
  }
  for (const m of maps) {
    assert.equal(m.visuel, `assets/maps/${m.slug}.webp`, m.slug);
    assert.equal(m.vignette, `assets/maps/vignettes/${m.slug}.webp`, m.slug);
    assert.ok(statSync(new URL(m.visuel, root)).size <= 300 * 1024, m.visuel);
    assert.ok(statSync(new URL(m.vignette, root)).size > 0, m.vignette);
  }
});

test('« Si banni » face à Ace : en défense, l’anti-brèche garde une réponse électrique (Bandit ou Kaid) dans ses remplaçants si l’attaque du même site ouvre avec Ace', () => {
  // Ubisoft, notes des designers Y10S4 : les brouilleurs de Mute n’arrêtent pas la SELMA d’Ace.
  // Rework 2026-12-11 : Kaid (52 % de ban) passe en dernier remplaçant ; Mute peut donc être 1er, mais jamais seul.
  const ANTI_BRECHE = ['bandit', 'mute', 'kaid'];
  let vus = 0;
  for (const m of maps) for (const c of m.compos.def) {
    if (!m.compos.atk.some(a => a.site === c.site && a.priorite[0] === 'ace')) continue;
    for (const a of c.agents) {
      if (!ANTI_BRECHE.includes(a.id)) continue;
      vus++;
      assert.ok(a.alt.some(x => x === 'bandit' || x === 'kaid'), `${m.slug} ${c.site} : ${a.id} sans remplaçant électrique face à Ace`);
    }
  }
  assert.ok(vus > 0, 'aucun site défense face à une attaque Ace');
});

/* ── Rework des compos, 2026-12-11 (bans Y11S3.3 : Mira 87 %, Snake 53 %, Kaid 52 %, Ace 43 %) ── */

const HARD = ['ace', 'thermite', 'hibana', 'maverick'];
const ANTI_BRECHE_DEF = ['bandit', 'kaid', 'mute', 'tubarao'];
const toutes = camp => maps.flatMap(m => m.compos[camp].map(c => ({ m, c, ou: `${m.slug} ${camp} ${c.site}` })));

test('bans Y11S3.3 (Designer’s Notes Y11S4) : top 10 exact par camp, aucune valeur Y11S3.1', () => {
  const t = camp => season.bans[camp].taux.map(x => `${x.id} ${x.pct}`);
  assert.deepEqual(t('def'), ['mira 87', 'kaid 52', 'azami 14', 'mute 8', 'bandit 7', 'thorn 7', 'valkyrie 4', 'goyo 2', 'clash 2', 'denari 1']);
  assert.deepEqual(t('atk'), ['solidsnake 53', 'ace 43', 'ram 21', 'thermite 15', 'dokkaebi 12', 'thatcher 12', 'maverick 9', 'fuze 3', 'kali 3', 'montagne 2']);
  for (const camp of ['atk', 'def']) {
    assert.match(season.bans[camp].periode, /^Y11S3\.3 · classé PC Platine\+/);
    assert.match(season.bans[camp].url, /2cTl5xJwzbwVnmhlz18dbd\/y11s4-designers-notes$/);
  }
});

test('règle 2 : Mira jamais dans le duo DEF ; duo = anti-brèche + (Wamai, Jäger, Thorn ou Melusi) quand Mira est titulaire', () => {
  let n = 0;
  for (const { c, ou } of toutes('def')) {
    if (!c.priorite.includes('mira')) continue;
    n++;
    assert.ok(c.priorite.indexOf('mira') >= 2, `${ou} : Mira dans le duo`);
    assert.ok(ANTI_BRECHE_DEF.includes(c.priorite[0]), `${ou} : duo sans anti-brèche en 1er`);
    assert.ok(['wamai', 'jager', 'thorn', 'melusi'].includes(c.priorite[1]), `${ou} : 2e pick ${c.priorite[1]}`);
  }
  assert.equal(n, 16);
});

test('règle 3 : Kaid jamais en priorite[0], toujours dernier de ses listes de remplaçants ; Bandit 1er des anti-brèche', () => {
  for (const camp of ['def', 'atk']) for (const { c, ou } of toutes(camp)) {
    assert.notEqual(c.priorite[0], 'kaid', ou);
    for (const a of c.agents) if (a.alt.includes('kaid')) assert.equal(a.alt.at(-1), 'kaid', `${ou} : ${a.id} ${a.alt}`);
    const ab = c.priorite.filter(id => ANTI_BRECHE_DEF.includes(id));
    if (ab.includes('bandit')) assert.equal(ab[0], 'bandit', `${ou} : ${ab}`);
  }
});

test('règle 4 : chaque compo DEF a un anti-brèche titulaire, en priorite[0]', () => {
  for (const { c, ou } of toutes('def')) {
    assert.ok(c.agents.some(a => ANTI_BRECHE_DEF.includes(a.id)), `${ou} : aucun anti-brèche`);
    assert.ok(ANTI_BRECHE_DEF.includes(c.priorite[0]), `${ou} : ${c.priorite[0]} en 1er`);
  }
});

test('règle 5 : Ace jamais 1er remplaçant, remplacé par Thermite/Hibana ; chaque compo ATK a un hard breacher de secours', () => {
  const DOUBLE = { oregon: 'Dortoirs / Chambre des enfants', lair: 'Contrôle principal / Salle R6',
    nighthavenlabs: 'Commandement / Serveurs', clubhouse: 'Chambre / Salle de sport' };
  for (const { m, c, ou } of toutes('atk')) {
    for (const a of c.agents) assert.notEqual(a.alt[0], 'ace', `${ou} : Ace 1er remplaçant de ${a.id}`);
    const ace = c.agents.find(a => a.id === 'ace');
    if (ace) assert.ok(['thermite', 'hibana'].includes(ace.alt[0]), `${ou} : remplaçant d'Ace ${ace.alt[0]}`);
    const premier = c.agents.find(a => a.id === c.priorite[0]);
    const secours = c.agents.filter(a => HARD.includes(a.id)).length >= 2 || HARD.includes(premier.alt[0]);
    assert.ok(secours, `${ou} : pas de hard breacher de secours`);
    if (c.priorite[0] === 'ace') {
      const double = DOUBLE[m.slug] === c.site;
      if (double) assert.ok(HARD.includes(c.priorite[1]), `${ou} : double brèche attendue`);
      else assert.equal(c.agents.find(a => a.id === c.priorite[1]).poste, 'Soutien brèche', `${ou} : duo Ace + soutien de brèche`);
    }
  }
});

test('règle 6 : Solid Snake jamais dans le trio (priorite[0..2]) ; Tachanka hors des 7 compos signalées', () => {
  for (const { c, ou } of toutes('atk')) assert.ok(!c.priorite.slice(0, 3).includes('solidsnake'), ou);
  const avecTachanka = toutes('def').filter(({ c }) => c.priorite.includes('tachanka')).map(({ ou }) => ou);
  assert.deepEqual(avecTachanka, ['bank def Casiers / Vidéosurveillance'], 'Tachanka seulement en 5-stack à Banque Casiers (non signalée)');
});

test('ban Ace en 1er là où une compo DEF joue Mute (Mute ne bloque pas la SELMA, Y10S4)', () => {
  for (const m of maps) {
    if (m.compos.def.some(c => c.agents.some(a => a.id === 'mute'))) assert.equal(m.bans.atk[0], 'ace', m.slug);
  }
});
