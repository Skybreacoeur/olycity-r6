// Lecture des replays R6 (.rec, format « dissect ») : en-tête en clair + corps compressé zstd.
// Méthode reprise de r6-dissect (Benjamin Ryan, licence MIT, voir CREDITS.md), réécrite en Node.
import { zstdDecompressSync } from 'node:zlib';

const ZSTD = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const SPAWN = Buffer.from([0xaf, 0x98, 0x99, 0xca]);
const SITE_COURANT = Buffer.from([0xfc, 0xc6, 0xa8, 0x60, 0x01]);
const CHAMPS_JOUEUR = new Set(['playerid', 'profileid', 'profileid$', 'playername', 'team', 'heroname', 'alliance', 'roleimage', 'rolename', 'roleportrait']);

/** Identifiants de map (worldid) → slug du site. Anciens et nouveaux ids (reworks Y10+). */
export const MAPS_REPLAY = {
  837214085: 'clubhouse', 407193663917: 'clubhouse',
  1378191338: 'kafe', 413845419788: 'kafe',
  1460220617: 'kanal', 441408792952: 'kanal',
  42090092951: 'coastline', 436375283234: 'coastline',
  88107330328: 'villa', 409325881472: 'villa',
  126196841359: 'fortress',
  231702797556: 'oregon',
  259816839773: 'chalet', 407558616688: 'chalet',
  305979357167: 'border', 407987100456: 'border',
  355496559878: 'bank', 413779563590: 'bank',
  362605108559: 'outback', 441825219764: 'outback',
  378595635123: 'nighthavenlabs', 418119057546: 'nighthavenlabs',
  379218689149: 'consulate', 418126004176: 'consulate',
  388073319671: 'lair', 417890697769: 'lair',
  419965653950: 'calypso-casino',
};

/** Modes « bombe » (classé, non classé, partie rapide). */
const MODES_BOMBE = new Set(['327933806', '400168582901']);
/** Types de partie personnalisée, exclus du journal. */
const TYPES_PERSO = new Set(['3', '4']);

/** En-tête : suite de [longueur u64 LE][texte] en paires clé/valeur, joueurs regroupés. */
export function lireEntete(buf) {
  let i = buf.indexOf(Buffer.from([8, 0, 0, 0, 0, 0, 0, 0]), 7); // 1re clé : « playerid » (8 caractères)
  if (buf.subarray(0, 7).toString('latin1') !== 'dissect' || i < 0) throw new Error('pas un replay dissect');
  const textes = [];
  while (i < buf.length - 8 && textes.length < 4000) {
    const n = Number(buf.readBigUInt64LE(i));
    if (n <= 0 || n > 300) break;
    textes.push(buf.subarray(i + 8, i + 8 + n).toString('utf8'));
    i += 8 + n;
  }
  const props = {}, joueurs = [];
  let cur = null;
  for (let k = 0; k + 1 < textes.length; k += 2) {
    const [cle, val] = [textes[k], textes[k + 1]];
    if (cle === 'playerid') { cur = {}; joueurs.push(cur); }
    if (CHAMPS_JOUEUR.has(cle)) { if (cur) cur[cle] = val; } else if (!(cle in props)) props[cle] = val;
  }
  return { props, joueurs };
}

/** Corps : sections zstd concaténées. */
export function lireCorps(buf) {
  const parts = [];
  let i = buf.indexOf(ZSTD);
  while (i >= 0) {
    let fin = buf.indexOf(ZSTD, i + 4), ok = false;
    for (;;) {
      try { parts.push(zstdDecompressSync(buf.subarray(i, fin < 0 ? buf.length : fin))); ok = true; break; }
      catch { if (fin < 0) break; fin = buf.indexOf(ZSTD, fin + 4); }
    }
    i = ok ? fin : buf.indexOf(ZSTD, i + 4);
  }
  return Buffer.concat(parts);
}

/** Site de bombe défendu (« 2F Gym | 2F Bedroom »), ou null. */
export function lireSite(corps) {
  const vus = new Map();
  for (let i = corps.indexOf(SPAWN); i >= 0; i = corps.indexOf(SPAWN, i + 4)) {
    const p = i + 4, n = corps[p];
    if (!(n > 0 && n < 120)) continue;
    const texte = corps.subarray(p + 1, p + 1 + n).toString('utf8');
    if (!texte.includes('<br/>')) continue;
    const fin = p + 1 + n, courant = corps.subarray(fin + 150, fin + 155).equals(SITE_COURANT);
    if (!vus.has(texte) || courant) vus.set(texte, courant || vus.get(texte));
  }
  const tous = [...vus];
  if (!tous.length) return null;
  const courants = tous.filter(([, c]) => c);
  return (courants.length ? courants.at(-1) : tous[0])[0].replace('<br/>', ' | ');
}

const ETAGES = { B: 'ss', B1: 'ss', '1F': 'rdc', '2F': '1', '3F': '2' };
const norm = s => String(s).normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();

/** Site anglais du replay → nom du bombsite sur notre site (table explicite, sinon étage unique). */
export function siteFrancais(map, siteEn, table = {}) {
  if (!map || !siteEn) return null;
  const pieces = siteEn.split(' | ').map(s => s.replace(/^(B1|B|1F|2F|3F) /, ''));
  const cle = pieces.map(norm).sort().join('+');
  const direct = table[map.slug]?.[cle];
  if (direct && map.sites.some(s => s.nom === direct)) return direct;
  const etage = ETAGES[siteEn.split(' ')[0]];
  const memes = map.sites.filter(s => s.etage === etage);
  return memes.length === 1 ? memes[0].nom : null;
}

/** Un round du replay → entrée de journal (nos joueurs seulement, en alias), ou null si inexploitable. */
export function versRound({ props, joueurs }, { site = null, maps, operators, alias, table }) {
  if (!MODES_BOMBE.has(props.gamemodeid) || TYPES_PERSO.has(props.matchtype)) return null;
  if (props.maxnbplayersperteam && props.maxnbplayersperteam !== '5') return null;
  const slug = MAPS_REPLAY[props.worldid];
  const map = maps.find(m => m.slug === slug);
  const nous = joueurs.filter(j => alias[norm(j.playername)]);
  if (!map || !nous.length || props.teamscore0 === undefined) return null;
  const equipe = Number(nous[0].team);
  const debut = Number(props[`startingteamscore${equipe}`]), fin = Number(props[`teamscore${equipe}`]);
  if (Number.isNaN(debut) || Number.isNaN(fin)) return null;
  const parNom = new Map(operators.map(o => [norm(o.nom), o]));
  const agents = {};
  let atk = 0, def = 0;
  for (const j of nous) {
    const op = parNom.get(norm(j.rolename));
    agents[alias[norm(j.playername)]] = op?.id ?? null;
    if (op?.camp === 'atk') atk++; else if (op?.camp === 'def') def++;
  }
  if (atk === def) return null; // camp indéterminé (agent inconnu)
  const d = /^(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)/.exec(props.datetime ?? '');
  return {
    id: `${(props.id ?? '').slice(0, 8)}-${props.roundnumber}`,
    date: d ? `${d[1]}-${d[2]}-${d[3]}T${d[4]}:${d[5]}` : null,
    map: slug,
    site: siteFrancais(map, site, table),
    camp: atk > def ? 'atk' : 'def',
    gagne: fin > debut,
    classe: props.matchtype === '2',
    agents,
  };
}
