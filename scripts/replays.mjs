// Journal des rounds joués, tiré des replays R6 enregistrés sur ce PC (dossier MatchReplay).
// Lancé en local (tâche planifiée Windows) : node scripts/replays.mjs [--push]
//   R6_REPLAYS          dossier MatchReplay (défaut : installation Steam)
//   scripts/joueurs.local.json  [{"alias":"Nico","noms":["PseudoUbisoft", ...]}]  (non versionné)
// Seuls nos joueurs (en alias) et leurs agents sont publiés ; les autres joueurs des replays ne sortent pas du PC.
// L'historique est conservé dans data/journal.json : un replay supprimé par le jeu ne fait pas disparaître ses rounds.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { lireEntete, lireCorps, lireSite, versRound } from './replay-lib.mjs';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = f => JSON.parse(readFileSync(join(racine, f), 'utf8'));
const dossier = process.env.R6_REPLAYS ?? "C:/Program Files (x86)/Steam/steamapps/common/Tom Clancy's Rainbow Six Siege/MatchReplay";
const fichierJoueurs = join(racine, 'scripts/joueurs.local.json');
if (!existsSync(fichierJoueurs)) { console.error('scripts/joueurs.local.json manquant.'); process.exit(1); }
if (!existsSync(dossier)) { console.error(`Dossier de replays introuvable : ${dossier}`); process.exit(1); }

const norm = s => String(s).normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
const alias = {};
for (const j of JSON.parse(readFileSync(fichierJoueurs, 'utf8'))) for (const n of j.noms) alias[norm(n)] = j.alias;
const ctx = { maps: lire('data/maps.json'), operators: lire('data/operators.json'), alias, table: lire('scripts/sites-replay.json') };

const cheminJournal = join(racine, 'data/journal.json');
const ancien = existsSync(cheminJournal) ? JSON.parse(readFileSync(cheminJournal, 'utf8')) : { rounds: [] };
const parId = new Map(ancien.rounds.map(r => [r.id, r]));
const avant = JSON.stringify([...parId.values()]);

let lus = 0, gardes = 0;
for (const match of readdirSync(dossier).filter(d => d.startsWith('Match-'))) {
  for (const f of readdirSync(join(dossier, match)).filter(f => f.endsWith('.rec'))) {
    try {
      const buf = readFileSync(join(dossier, match, f));
      const entete = lireEntete(buf);
      lus++;
      const id = `${(entete.props.id ?? '').slice(0, 8)}-${entete.props.roundnumber}`;
      if (parId.has(id) && parId.get(id).site) continue; // déjà au journal
      const round = versRound(entete, { ...ctx, site: lireSite(lireCorps(buf)) });
      if (round) { parId.set(round.id, round); gardes++; }
    } catch (e) { console.error(`${match}/${f} : ${e.message}`); }
  }
}

const rounds = [...parId.values()].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.id.localeCompare(b.id));
console.log(`${lus} replays lus, ${gardes} rounds ajoutés, ${rounds.length} au journal.`);
if (JSON.stringify(rounds) === avant) { console.log('Rien de nouveau.'); process.exit(0); }
writeFileSync(cheminJournal, JSON.stringify({
  maj: new Date().toISOString(),
  source: 'Replays enregistrés par le jeu (MatchReplay), lus avec une méthode reprise de r6-dissect (MIT).',
  rounds,
}, null, 1) + '\n');

if (process.argv.includes('--push')) {
  const git = (...a) => execFileSync('git', a, { cwd: racine, stdio: 'inherit' });
  git('pull', '--rebase', '--autostash', '-q', 'origin', 'main');
  execFileSync(process.execPath, [join(racine, 'scripts/sw-version.mjs')], { cwd: racine, stdio: 'inherit' });
  git('add', 'data/journal.json', 'sw.js');
  git('commit', '-q', '-m', `Journal : rounds du ${new Date().toISOString().slice(0, 10)}`);
  git('push', '-q', 'origin', 'HEAD:main');
  console.log('Journal publié.');
}
