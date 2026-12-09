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
    assert.ok(m.notes.length >= 2 && m.notes.length <= 4, `${slug} : notes`);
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
  const mira = maps.flatMap(x => x.notes).filter(n => n.texte.includes('89 %'));
  assert.ok(mira.length && mira.every(n => n.texte.includes('Y11S3.1')), 'Mira 89 % daté Y11S3.1');
});

test('les remplaçants de Mira sont des ancres (Maestro, Doc, Warden)', () => {
  for (const map of maps) for (const c of map.compos.def) for (const a of c.agents) {
    if (a.id === 'mira') for (const alt of a.alt) assert.ok(['maestro', 'doc', 'warden'].includes(alt), `${map.slug} : ${alt}`);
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
    { id: 'mira', poste: 'Ancre', alt: ['maestro'] }, agent('d2', 'd6'), agent('d3', 'd6'), agent('d4', 'd6'), agent('d5', 'd1')] };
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

test('étages des bombsites conformes à R6S Gemi Tactics (1F = rdc, 2F = 1, 3F = 2, Basement = ss)', () => {
  // Étage relevé chez Gemi (gemi-maps.jsonl, 2026-12-09), converti avec la table du registre.
  const ATTENDU = {
    bank: { 'Bureau du PDG / Salon de direction': '1', 'Salle du personnel / Guichets': 'rdc', 'Casiers / Vidéosurveillance': 'ss' },
    border: { 'Armurerie / Casiers': '1', 'Ventilation / Atelier': '1', 'Toilettes / Guichets': 'rdc' },
    chalet: { 'Chambre principale / Piano': '1', 'Bar / Salle de jeux': 'rdc', 'Motoneiges / Cave à vin': 'ss' },
    clubhouse: { 'Chambre / Salle de sport': '1', "Vidéosurveillance / Salle de l'argent": '1', 'Armurerie / Église': 'ss' },
    coastline: { 'Narguilé / Billard': '1', 'Penthouse / Cinéma': '1', 'Cuisine / Service': 'rdc' },
    consulate: { 'Salle de réunion / Bureau du consul': '1', 'Hall / Piano': 'rdc', 'Garage / Cafétéria': 'ss' },
    fortress: { 'Commandant / Hammam': '1', 'Dortoir / Briefing': '1', 'Cuisine / Cafétéria': 'rdc' },
    kafe: { 'Bar / Salon cocktail': '2', 'Cheminée / Salle de lecture': '1', 'Service / Cuisine': 'rdc' },
    lair: { 'Contrôle principal / Salle R6': '1', 'Dortoir / Briefing': 'rdc', 'Décontamination / Sécurité': 'ss' },
    nighthavenlabs: { 'Commandement / Serveurs': '1', 'Cuisine / Cafétéria': 'rdc', 'Assembly / Tank': 'ss' },
    oregon: { 'Dortoirs / Chambre des enfants': '1', 'Cuisine / Salle à manger': 'rdc', 'Buanderie / Réserve': 'ss' },
    villa: { 'Aviateur / Salle de jeux': '1', 'Trophées / Statues': '1', "Atelier d'art / Ancien bureau": 'ss' },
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
