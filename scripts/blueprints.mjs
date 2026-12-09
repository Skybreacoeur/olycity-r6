// Convertit les blueprints Ubisoft (_sources/blueprints-raw) en WebP 1600 px (≤ 250 Ko)
// et renseigne etages[] dans data/maps.json. Relançable.
// Usage : node scripts/blueprints.mjs <raw> <out> [mapping.json] [maps.json]
// Nécessite Playwright global + Chrome installé.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const PLAYWRIGHT = 'file:///C:/Users/Skybreaker/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs';
const WIDTH = 1600;
const MAX_BYTES = 245 * 1024; // marge sous la limite de 250 Ko

export async function convert(mapping, rawDir, outDir) {
  const { chromium } = await import(PLAYWRIGHT);
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const result = {};
  await mkdir(outDir, { recursive: true });
  for (const [slug, floors] of Object.entries(mapping)) {
    result[slug] = [];
    for (const f of floors) {
      const bytes = await readFile(join(rawDir, slug, f.file));
      const src = `data:image/${f.file.endsWith('.png') ? 'png' : 'jpeg'};base64,${bytes.toString('base64')}`;
      const out = `${slug}-${f.id}.webp`;
      // Image injectée en data: URL : canvas jamais « tainted ».
      const dataUrl = await page.evaluate(async ({ src, WIDTH, MAX_BYTES }) => {
        const img = new Image();
        await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('chargement impossible')); img.src = src; });
        const c = document.createElement('canvas');
        c.width = WIDTH; c.height = Math.round(img.naturalHeight * WIDTH / img.naturalWidth);
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, c.width, c.height);
        let q = 0.8, url;
        do { url = c.toDataURL('image/webp', q); q -= 0.05; }
        while (url.length * 0.75 > MAX_BYTES && q > 0.2);
        return url;
      }, { src, WIDTH, MAX_BYTES });
      const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
      await writeFile(join(outDir, out), buf);
      result[slug].push({ id: f.id, label: f.label, image: `assets/plans/${out}` });
      console.log(`${out} ${(buf.length / 1024).toFixed(0)} Ko`);
    }
  }
  await browser.close();
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL('.', import.meta.url));
  const [raw, out, mappingPath = join(here, 'blueprints.json'), mapsPath = join(here, '../data/maps.json')] = process.argv.slice(2);
  if (!raw || !out) { console.error('Usage : node scripts/blueprints.mjs <raw> <out> [mapping.json] [maps.json]'); process.exit(1); }
  const mapping = JSON.parse(await readFile(mappingPath, 'utf8'));
  const etages = await convert(mapping, resolve(raw), resolve(out));
  const maps = JSON.parse(await readFile(mapsPath, 'utf8'));
  for (const m of maps) if (etages[m.slug]) m.etages = etages[m.slug];
  await writeFile(mapsPath, JSON.stringify(maps, null, 2) + '\n');
}
