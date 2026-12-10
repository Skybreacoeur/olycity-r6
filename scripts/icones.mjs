// Icônes PWA (manifest.webmanifest, apple-touch-icon) tirées du logo OLYCITY R6 de la barre du haut.
//   assets/icons/icon-192.png, icon-512.png (logo plein cadre), icon-maskable-512.png (zone sûre 80 %),
//   icon-180.png (écran d'accueil iOS). Relançable.
// Usage : node scripts/icones.mjs   (nécessite Playwright global + Chrome installé, comme visuels.mjs)
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const PLAYWRIGHT = 'file:///C:/Users/Skybreaker/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'assets', 'icons');
const NOIR = '#0b0c10';

/** Même dessin que le logo de la barre du haut (cadre rouge + trait blanc), sur fond noir. */
const svg = (taille, marge) => {
  const k = (1 - 2 * marge) * taille / 32;
  const o = marge * taille;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 ${taille} ${taille}">
  <rect width="${taille}" height="${taille}" fill="${NOIR}"/>
  <g transform="translate(${o} ${o}) scale(${k})">
    <rect width="32" height="32" rx="4" fill="#14161c"/>
    <path d="M9 8h14v16H9z" fill="none" stroke="#ff4656" stroke-width="3"/>
    <path d="M16 8v16" stroke="#f2f0ea" stroke-width="2"/>
  </g></svg>`;
};

const ICONES = [
  ['icon-192.png', 192, 0.06],
  ['icon-512.png', 512, 0.06],
  ['icon-maskable-512.png', 512, 0.2],
  ['icon-180.png', 180, 0.1],
];

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await mkdir(OUT, { recursive: true });
for (const [nom, taille, marge] of ICONES) {
  await page.setViewportSize({ width: taille, height: taille });
  await page.setContent(`<style>html,body{margin:0;background:${NOIR}}svg{display:block}</style>${svg(taille, marge)}`);
  await writeFile(join(OUT, nom), await page.screenshot({ type: 'png', omitBackground: false }));
  console.log(nom);
}
await browser.close();
