// État de navigation de l'outil Maps : URL, mémoire locale, raccourcis clavier.
// Fonctions pures (aucun accès au DOM ni à localStorage) : testées sous Node.
import { stackValide, bannisValides } from './render-map.mjs';

/** Nombre maximal d'agents bannis gardés dans l'URL (3 rounds de bans × marge). */
const MAX_BANNIS = 12;

export const CAMPS = ['def', 'atk'];
export const VUES = ['compos', 'plan'];

/** Texte sans accents, en minuscules, pour comparer noms et recherches (« Forteresse » = « forteresse »). */
export const normaliser = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const cle = v => normaliser(v).replace(/[^a-z0-9]+/g, '');

/** Slug d'une map à partir de ?m= : slug exact, ou nom FR / EN sans accents ni espaces (« banque », « club-house »). */
export function resoudreSlug(maps, v) {
  if (typeof v !== 'string' || !v.trim()) return null;
  const liste = maps ?? [];
  if (liste.some(m => m.slug === v)) return v;
  const k = cle(v);
  if (!k) return null;
  return liste.find(m => cle(m.slug) === k || cle(m.nom) === k || cle(m.nomEn) === k)?.slug ?? null;
}

/**
 * Lit la query : ?m=<map>&c=def|atk&s=<bombsite 1..n>&v=plan&n=2|3|5&b=<agents bannis, séparés par des virgules>.
 * Renvoie seulement les valeurs valides (les autres sont absentes) ; `inconnue` garde un ?m= non reconnu.
 */
export function lireUrl(search, maps) {
  const q = new URLSearchParams(search ?? '');
  const out = {};
  const m = q.get('m');
  if (m !== null && m !== '') {
    const slug = resoudreSlug(maps, m);
    if (slug) out.slug = slug; else out.inconnue = m;
  }
  const c = q.get('c');
  if (CAMPS.includes(c)) out.camp = c;
  const s = q.get('s');
  if (s !== null && /^[1-9]\d?$/.test(s)) out.site = Number(s) - 1;
  const v = q.get('v');
  if (VUES.includes(v)) out.vue = v;
  const n = q.get('n');
  if (n !== null && String(stackValide(n)) === n) out.stack = Number(n);
  const b = bannisValides((q.get('b') ?? '').split(',')).slice(0, MAX_BANNIS);
  if (b.length) out.bannis = b;
  return out;
}

/** Query canonique d'un état complet : map, camp et bombsite toujours ; vue seulement si Plan. */
export function ecrireUrl({ slug, camp, site = 0, vue, stack, bannis }) {
  const q = new URLSearchParams();
  q.set('m', slug);
  q.set('c', CAMPS.includes(camp) ? camp : 'def');
  q.set('s', String((Number.isInteger(site) && site >= 0 ? site : 0) + 1));
  if (vue === 'plan') q.set('v', 'plan');
  q.set('n', String(stackValide(stack)));
  const b = bannisValides(bannis).slice(0, MAX_BANNIS);
  if (b.length) q.set('b', b.join(','));
  return `?${q}`.replace(/%2C/g, ',');
}

/** Mémoire par map (JSON de localStorage) : { [slug]: { c, s } }, nettoyée. */
export function lireMemoire(json) {
  let brut;
  try { brut = JSON.parse(json ?? 'null'); } catch { return {}; }
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return {};
  const out = {};
  for (const [slug, v] of Object.entries(brut)) {
    if (!/^[\w-]+$/.test(slug) || !v || typeof v !== 'object') continue;
    const e = {};
    if (CAMPS.includes(v.c)) e.c = v.c;
    if (Number.isInteger(v.s) && v.s >= 0 && v.s < 20) e.s = v.s;
    out[slug] = e;
  }
  return out;
}

/** Nouvelle mémoire avec le camp et le bombsite de `slug` (l'objet reçu n'est pas modifié). */
export const memoriser = (memoire, slug, { camp, site }) => ({ ...memoire, [slug]: { c: camp, s: site } });

/**
 * État initial. Priorité : URL, puis mémoire (dernière map, camp et bombsite de cette map,
 * taille de groupe), puis défauts (Banque, Défense, 1er bombsite, Compos, duo).
 * `courant` (camp affiché) sert de repli au camp quand on change pour une map jamais ouverte.
 */
export function resoudreEtat({ maps, url = {}, derniere, memoire = {}, stack, courant } = {}) {
  const ok = s => (maps ?? []).some(m => m.slug === s);
  const slug = ok(url.slug) ? url.slug : ok(derniere) ? derniere : ok('bank') ? 'bank' : maps?.[0]?.slug;
  const mem = memoire[slug] ?? {};
  return {
    slug,
    camp: url.camp ?? mem.c ?? courant?.camp ?? 'def',
    site: url.site ?? mem.s ?? 0,
    vue: url.vue ?? courant?.vue ?? 'compos',
    stack: url.stack ?? stackValide(stack),
    bannis: url.bannis ?? [],
    inconnue: url.inconnue ?? null,
  };
}

/** Map voisine dans l'ordre du sélecteur (boucle aux extrémités). */
export function voisine(maps, slug, delta) {
  const liste = maps ?? [];
  if (!liste.length) return null;
  const i = liste.findIndex(m => m.slug === slug);
  return liste[((i < 0 ? 0 : i + delta) % liste.length + liste.length) % liste.length].slug;
}

/** Maps qui correspondent à une recherche (nom FR, nom EN ou slug, sans accents ; début de mot d'abord). */
export function filtrerMaps(maps, requete) {
  const q = normaliser(requete);
  const liste = maps ?? [];
  if (!q) return liste.map(m => m.slug);
  const champs = m => [m.nom, m.nomEn, m.slug].map(normaliser);
  const debut = liste.filter(m => champs(m).some(c => c.startsWith(q) || c.split(/[\s-]+/).some(w => w.startsWith(q))));
  const dedans = liste.filter(m => !debut.includes(m) && champs(m).some(c => c.includes(q)));
  return [...debut, ...dedans].map(m => m.slug);
}

/**
 * Raccourci clavier → action, ou null.
 *   /            ouvrir la recherche de map
 *   [ ]          map précédente / suivante ; ← → aussi, hors widget (onglets, boutons de groupe)
 *   d a          Défense / Attaque
 *   1 à 4        bombsite
 * Jamais pendant une saisie, jamais avec Ctrl / Cmd / Alt.
 * `ev` : { key, ctrlKey, metaKey, altKey }, `cible` : { saisie: bool, widget: bool }.
 */
export function raccourci(ev, cible = {}) {
  if (!ev || cible.saisie || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return null;
  const k = ev.key;
  if (k === '/') return { type: 'recherche' };
  if (k === '[') return { type: 'map', delta: -1 };
  if (k === ']') return { type: 'map', delta: 1 };
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && !cible.widget) return { type: 'map', delta: k === 'ArrowLeft' ? -1 : 1 };
  if (k === 'd' || k === 'D') return { type: 'camp', camp: 'def' };
  if (k === 'a' || k === 'A') return { type: 'camp', camp: 'atk' };
  if (/^[1-4]$/.test(k ?? '')) return { type: 'site', index: Number(k) - 1 };
  return null;
}

/** Nature de l'élément qui a le focus, pour `raccourci` (DOM réel ou objet de test). */
export function decrireCible(el) {
  if (!el || !el.tagName) return { saisie: false, widget: false };
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute?.('type') ?? '').toLowerCase();
  const saisie = Boolean(el.isContentEditable) || tag === 'textarea' || tag === 'select'
    || (tag === 'input' && !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color'].includes(type));
  const role = el.getAttribute?.('role') ?? '';
  const widget = ['tab', 'slider', 'listbox', 'option', 'menuitem', 'radio'].includes(role) || tag === 'input';
  return { saisie, widget };
}
