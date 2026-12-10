// Convertit les visuels officiels Ubisoft (_sources/visuels) en WebP pour le site, puis renseigne
// `icone` dans data/operators.json et `visuel` / `vignette` dans data/maps.json. Relançable.
//   badges d'agents : _sources/visuels/agents/<id>.png  → assets/agents/<id>.webp (128 px, alpha conservé)
//   images de maps  : _sources/visuels/maps/<slug>.jpg|png → assets/maps/<slug>.webp (≤ 1600 px, ≤ 300 Ko)
//                                                       + assets/maps/vignettes/<slug>.webp (96x60, recadrée :
//                                                         la vignette du sélecteur s'affiche en 48x30, ×2 pour les écrans denses)
// Les images de maps ne sont jamais agrandies : une source de 960 px reste à 960 px (agrandir
// ajoute du poids sans ajouter de détail ; le navigateur met à l'échelle de toute façon).
// Usage : node scripts/visuels.mjs   (nécessite Playwright global + Chrome installé, comme blueprints.mjs)
//         node scripts/visuels.mjs --vignettes   (vignettes seules ; ne touche ni aux JSON ni aux autres images)
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, basename, resolve } from 'node:path';

const PLAYWRIGHT = 'file:///C:/Users/Skybreaker/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, '_sources', 'visuels');
const BADGE = 128;
const MAP_W = 1600;
const THUMB = { w: 96, h: 60 }; // 2 × la case affichée (48x30 PC, 42x28 mobile)
const MAP_MAX = 295 * 1024;   // marge sous 300 Ko
const THUMB_MAX = 8 * 1024;

const mime = f => (extname(f).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg');

/** Redimensionne dans Chrome (canvas) et encode en WebP sous `max` octets. Data URL : canvas jamais « tainted ». */
async function encode(page, bytes, file, { width, square = false, cover = null, max }) {
  const src = `data:${mime(file)};base64,${bytes.toString('base64')}`;
  const url = await page.evaluate(async ({ src, width, square, cover, max }) => {
    const img = new Image();
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('chargement impossible')); img.src = src; });
    const w = cover ? cover.w : Math.min(width, img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = w; c.height = cover ? cover.h : square ? w : Math.round(img.naturalHeight * w / img.naturalWidth);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    if (cover) {
      // Recadrage centré façon object-fit: cover, réduit en deux passes (moins d'aliasing).
      const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const sw = c.width / k, sh = c.height / k;
      const mid = document.createElement('canvas');
      mid.width = c.width * 4; mid.height = c.height * 4;
      const mg = mid.getContext('2d');
      mg.imageSmoothingQuality = 'high';
      mg.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, mid.width, mid.height);
      g.drawImage(mid, 0, 0, c.width, c.height);
    } else if (square) {
      // Les badges Ubisoft n'ont pas tous la même marge : on recadre sur la partie visible
      // (alpha > 8) puis on la centre avec une marge fixe, pour des badges de même taille à l'écran.
      const t = document.createElement('canvas');
      t.width = img.naturalWidth; t.height = img.naturalHeight;
      const tg = t.getContext('2d');
      tg.drawImage(img, 0, 0);
      const { data } = tg.getImageData(0, 0, t.width, t.height);
      let x0 = t.width, y0 = t.height, x1 = -1, y1 = -1;
      for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) {
        if (data[(y * t.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = t.width - 1; y1 = t.height - 1; }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      const inner = w * 0.92;
      const k = inner / Math.max(bw, bh);
      g.drawImage(t, x0, y0, bw, bh, (w - bw * k) / 2, (w - bh * k) / 2, bw * k, bh * k);
    } else {
      g.drawImage(img, 0, 0, c.width, c.height);
    }
    let q = 0.86, out;
    do { out = c.toDataURL('image/webp', q); q -= 0.04; } while (out.length * 0.75 > max && q > 0.2);
    return out;
  }, { src, width, square, cover, max });
  return Buffer.from(url.split(',')[1], 'base64');
}

/** Vignettes seules, depuis les sources (_sources/visuels/maps) : chemins inchangés, JSON intacts. */
export async function vignettes() {
  const { chromium } = await import(PLAYWRIGHT);
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const maps = JSON.parse(await readFile(join(ROOT, 'data', 'maps.json'), 'utf8'));
  const mapFiles = await readdir(join(SRC, 'maps'));
  let total = 0;
  for (const m of maps) {
    const f = mapFiles.find(x => basename(x, extname(x)) === m.slug);
    if (!f) { console.warn(`visuel absent : ${m.slug}`); continue; }
    const small = await encode(page, await readFile(join(SRC, 'maps', f)), f, { cover: THUMB, max: THUMB_MAX });
    await writeFile(join(ROOT, 'assets', 'maps', 'vignettes', `${m.slug}.webp`), small);
    total += small.length;
    console.log(`${m.slug} vignette ${(small.length / 1024).toFixed(1)} Ko`);
  }
  console.log(`total ${(total / 1024).toFixed(0)} Ko`);
  await browser.close();
}

export async function run() {
  const { chromium } = await import(PLAYWRIGHT);
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto('about:blank');

  const opsPath = join(ROOT, 'data', 'operators.json');
  const mapsPath = join(ROOT, 'data', 'maps.json');
  const operators = JSON.parse(await readFile(opsPath, 'utf8'));
  const maps = JSON.parse(await readFile(mapsPath, 'utf8'));

  await mkdir(join(ROOT, 'assets', 'agents'), { recursive: true });
  const badges = new Set((await readdir(join(SRC, 'agents'))).filter(f => f.endsWith('.png')).map(f => basename(f, '.png')));
  for (const op of operators) {
    if (!badges.has(op.id)) { console.warn(`badge absent : ${op.id}`); op.icone = ''; continue; }
    const file = join(SRC, 'agents', `${op.id}.png`);
    const buf = await encode(page, await readFile(file), file, { width: BADGE, square: true, max: 24 * 1024 });
    await writeFile(join(ROOT, 'assets', 'agents', `${op.id}.webp`), buf);
    op.icone = `assets/agents/${op.id}.webp`;
  }
  console.log(`${operators.filter(o => o.icone).length}/${operators.length} badges`);

  await mkdir(join(ROOT, 'assets', 'maps', 'vignettes'), { recursive: true });
  const mapFiles = await readdir(join(SRC, 'maps'));
  for (const m of maps) {
    const f = mapFiles.find(x => basename(x, extname(x)) === m.slug);
    if (!f) { console.warn(`visuel absent : ${m.slug}`); continue; }
    const bytes = await readFile(join(SRC, 'maps', f));
    const big = await encode(page, bytes, f, { width: MAP_W, max: MAP_MAX });
    const small = await encode(page, bytes, f, { cover: THUMB, max: THUMB_MAX });
    await writeFile(join(ROOT, 'assets', 'maps', `${m.slug}.webp`), big);
    await writeFile(join(ROOT, 'assets', 'maps', 'vignettes', `${m.slug}.webp`), small);
    m.visuel = `assets/maps/${m.slug}.webp`;
    m.vignette = `assets/maps/vignettes/${m.slug}.webp`;
    console.log(`${m.slug} ${(big.length / 1024).toFixed(0)} Ko / vignette ${(small.length / 1024).toFixed(0)} Ko`);
  }
  await browser.close();
  await writeFile(opsPath, JSON.stringify(operators, null, 2) + '\n');
  await writeFile(mapsPath, JSON.stringify(maps, null, 2) + '\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--vignettes')) await vignettes(); else await run();
}
