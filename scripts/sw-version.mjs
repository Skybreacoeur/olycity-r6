// VERSION du service worker = empreinte du contenu des fichiers pré-cachés (COQUILLE de sw.js).
// Plus besoin de la changer à la main : un fichier pré-caché modifié change l'empreinte, donc sw.js,
// donc le navigateur installe le nouveau service worker. `npm test` échoue si elle n'est pas à jour.
// Usage : npm run sw-version   (relançable ; ne réécrit sw.js que si l'empreinte a changé)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const TEXTE = /\.(html|css|m?js|json|webmanifest|svg|txt)$/i;
const RE_VERSION = /const VERSION = '([^']*)';/;

/** Fichiers pré-cachés listés dans sw.js (sans './', alias de index.html). */
export function fichiersPrecache(sw) {
  const bloc = sw.match(/const COQUILLE = \[([\s\S]*?)\];/);
  if (!bloc) throw new Error('COQUILLE introuvable dans sw.js');
  return [...bloc[1].matchAll(/'([^']+)'/g)].map(x => x[1]).filter(f => f !== './');
}

/** Empreinte (12 caractères hex) des chemins + contenus ; fins de ligne normalisées pour les textes. */
export function empreinte(root = ROOT) {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const h = createHash('sha256');
  for (const f of fichiersPrecache(sw).sort()) {
    let contenu = readFileSync(new URL(f, root));
    if (TEXTE.test(f)) contenu = Buffer.from(contenu.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    h.update(f).update('\0').update(contenu).update('\0');
  }
  return h.digest('hex').slice(0, 12);
}

/** VERSION actuellement écrite dans sw.js. */
export const versionActuelle = (root = ROOT) => readFileSync(new URL('sw.js', root), 'utf8').match(RE_VERSION)?.[1] ?? null;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const url = new URL('sw.js', ROOT);
  const sw = readFileSync(url, 'utf8');
  const v = empreinte();
  if (sw.match(RE_VERSION)?.[1] === v) console.log(`sw.js : VERSION déjà à jour (${v})`);
  else {
    writeFileSync(url, sw.replace(RE_VERSION, `const VERSION = '${v}';`));
    console.log(`sw.js : VERSION = ${v}`);
  }
}
