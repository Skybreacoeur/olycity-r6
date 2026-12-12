// Met à jour data/equipe.json (puis sw-version : le fichier est pré-caché) : rank et stats d'agents (classé, saison en cours + précédente)
// de chaque joueur, via l'API Arenyze (https://docs.arenyze.com/r6). Lancé chaque nuit par
// .github/workflows/equipe.yml. La clé et les pseudos Ubisoft restent dans les secrets GitHub :
//   ARENYZE_KEY  clé API (tableau de bord Arenyze)
//   R6_JOUEURS   JSON [{"alias":"Sky","nom":"PseudoUbisoft","plateforme":"uplay"|"psn"|"xbl"}]
// Seul l'alias est publié sur le site, jamais le pseudo Ubisoft.
import { readFileSync, writeFileSync } from 'node:fs';
import { ficheJoueur, saisonPrecedente } from '../js/equipe.mjs';

const API = 'https://public-api.arenyze.com/r6/api/v2';
const ROOT = new URL('../', import.meta.url);
const cle = process.env.ARENYZE_KEY;
const joueurs = JSON.parse(process.env.R6_JOUEURS ?? '[]');
if (!cle || !Array.isArray(joueurs) || !joueurs.length) {
  console.error('ARENYZE_KEY et R6_JOUEURS sont requis.');
  process.exit(1);
}
const saison = JSON.parse(readFileSync(new URL('data/season.json', ROOT), 'utf8')).saison;
const saisons = [saison, saisonPrecedente(saison)].filter(Boolean);

const pause = ms => new Promise(r => setTimeout(r, ms));

/** Appel API avec reprises : 429 / 5xx réessayés (2 s, 5 s, 10 s, 20 s), une pause entre deux appels. */
async function appel(chemin, params) {
  const url = `${API}/${chemin}?${new URLSearchParams(params)}`;
  for (const attente of [2000, 5000, 10000, 20000, null]) {
    await pause(1200);
    const rep = await fetch(url, { headers: { 'api-key': cle } });
    if (rep.ok) return rep.json();
    const texte = await rep.text().catch(() => '');
    const corps = texte.slice(0, 160).replace(/\s+/g, ' ');
    if (attente === null || !(rep.status === 429 || rep.status >= 500)) throw new Error(`${chemin} : HTTP ${rep.status} ${corps}`);
    // Le service indique parfois combien attendre (retryAfter, en secondes) : on le respecte.
    let apres = 0;
    try { apres = Number(JSON.parse(texte).retryAfter) * 1000 || 0; } catch { /* corps non JSON */ }
    const delai = Math.min(60000, Math.max(attente, apres));
    console.log(`  ${chemin} : HTTP ${rep.status}, nouvel essai dans ${delai / 1000} s`);
    await pause(delai);
  }
}

// Données de la veille : un joueur en échec garde sa dernière fiche au lieu de disparaître.
let veille = [];
try { veille = JSON.parse(readFileSync(new URL('data/equipe.json', ROOT), 'utf8')).joueurs ?? []; } catch { /* premier lancement */ }
const fiches = [];
let echecs = 0;
for (const j of joueurs) {
  const base = { nameOnPlatform: j.nom, platformType: j.plateforme ?? 'uplay' };
  try {
    const profil = await appel('profile', base);
    const listes = [];
    for (const s of saisons) listes.push(await appel('operators', { ...base, seasonYear: s, modes: 'ranked' }));
    fiches.push(ficheJoueur(j.alias, profil, listes));
    console.log(`${j.alias} : ok`);
  } catch (e) {
    console.error(`${j.alias} : ${e.message}`); // un joueur en échec n'empêche pas les autres
    echecs++;
    const ancienne = veille.find(f => f.alias === j.alias);
    if (ancienne) { fiches.push(ancienne); console.log(`  ${j.alias} : fiche de la veille conservée`); }
  }
}
if (!fiches.length) { console.error('Aucun joueur récupéré : fichier inchangé.'); process.exit(1); }
const sortie = { maj: new Date().toISOString(), source: 'Arenyze (API non officielle)', saisons, joueurs: fiches };
writeFileSync(new URL('data/equipe.json', ROOT), `${JSON.stringify(sortie, null, 2)}\n`);
console.log(`data/equipe.json : ${fiches.length} joueur(s)`);
