import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../js/data.mjs';
import {
  renderMapTool, renderCompo, renderMapPicker, renderHero, renderPlan, renderCompos,
  heroTags, stratsUrl, choisirMap, legendeEtage, STRATS_HOME, stackValide, conseilsCumules, reperesValides, marquerLieux, renderReperes,
} from '../js/render-map.mjs';

const dir = fileURLToPath(new URL('../data/', import.meta.url));
const operators = await loadJson(dir + 'operators.json');
const real = await loadJson(dir + 'maps.json');
const season = await loadJson(dir + 'season.json');
const ids = camp => operators.filter(o => o.camp === camp).map(o => o.id);
const [d1, d2, d3, d4, d5, d6, d7, d8, d9, d10, d11] = ids('def');
const [a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11] = ids('atk');
const nom = id => operators.find(o => o.id === id).nom;
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bank = real.find(m => m.slug === 'bank');

const compoDef = { site: 'Coffre', origine: 'OLYCITY', agents: [d1, d2, d3, d4, d5].map((id, i) => ({ id, poste: `Poste ${i + 1}`, alt: [[d6, d7, d8, d9, d10][i]] })) };
const compoAtk = { site: 'Coffre', origine: 'OLYCITY', agents: [a1, a2, a3, a4, a5].map((id, i) => ({ id, poste: `Entrée ${i + 1}`, alt: [[a6, a7, a8, a9, a10][i]] })) };
const full = {
  slug: 'bank', nom: 'Banque', nomEn: 'Bank', pro: true,
  etages: [{ id: 'rdc', label: 'RDC', image: 'assets/plans/bank-rdc.webp' }, { id: '1', label: '1er', image: 'assets/plans/bank-1.webp' }],
  equilibre: { atk: 48, def: 52, source: 'Ubisoft Stats', periode: 'Y11S3 · Platine+', url: 'https://example.com/stats' },
  sites: [{ etage: 'rdc', nom: 'Coffre' }],
  bans: { atk: [a11], def: [d11], source: 'Ubisoft', periode: 'Y11S3', url: 'https://example.com/bans' },
  compos: { def: [compoDef], atk: [compoAtk] },
  notes: [{ texte: 'Tenir <b>le hall</b>', origine: 'OLYCITY' }],
  strats: 'https://strats.olycity.fr/#bank',
  visuel: 'assets/maps/bank.webp', vignette: 'assets/maps/vignettes/bank.webp',
};
const section = (html, re_) => html.match(re_)?.[0] ?? '';

/* ── Sélecteur de maps ── */

test('sélecteur : 15 vignettes (image + nom), lien index.html?m=, active en aria-current, pastille Pro sur les 9 maps pros', () => {
  const html = renderMapPicker(real, 'villa');
  assert.match(html, /<nav class="map-picker" aria-label="Choisir la map">/);
  const chips = html.match(/<a class="map-chip"[^>]*>/g);
  assert.equal(chips.length, 15);
  real.forEach(m => {
    assert.ok(html.includes(`href="index.html?m=${m.slug}" data-slug="${m.slug}"`), m.slug);
    assert.ok(html.includes(`src="${m.vignette}"`), `${m.slug} vignette`);
  });
  assert.deepEqual(chips.filter(c => c.includes('aria-current')), ['<a class="map-chip" href="index.html?m=villa" data-slug="villa" aria-current="true">']);
  assert.doesNotMatch(html, /pill-pro/); // pastille Pro retirée (sans utilité pendant le pick)
  assert.match(html, /<img class="map-chip-img"[^>]*alt=""[^>]*loading="lazy"/);
});

test('sélecteur : texte échappé, slug non sûr ignoré', () => {
  const html = renderMapPicker([{ slug: 'a', nom: '<img src=x onerror=1>', pro: false }, { slug: 'b"><script>', nom: 'X', pro: false }], 'a');
  assert.doesNotMatch(html, /<img src=x|<script>/);
  assert.equal((html.match(/class="map-chip"/g) ?? []).length, 1);
});

test('choisirMap : ?m= valide, sinon dernière map retenue, sinon Banque ; slug inconnu signalé', () => {
  assert.deepEqual(choisirMap(real, 'villa', 'kafe'), { slug: 'villa', inconnue: false });
  assert.deepEqual(choisirMap(real, null, 'kafe'), { slug: 'kafe', inconnue: false });
  assert.deepEqual(choisirMap(real, null, null), { slug: 'bank', inconnue: false });
  assert.deepEqual(choisirMap(real, 'nope', 'zzz'), { slug: 'bank', inconnue: true });
});

/* ── Hero ── */

test('hero compact : visuel (fetchpriority, pas lazy), nom en h1, tags tirés des données, ATK/DEF sourcés, pas de paragraphe', () => {
  const html = renderHero(bank, season);
  assert.match(html, /<img class="hero-img" src="assets\/maps\/bank\.webp" alt="Visuel officiel de Banque \(Ubisoft\)"[^>]*fetchpriority="high"/);
  assert.doesNotMatch(html, /loading="lazy"/);
  assert.match(html, /<h1 class="hero-titre">Banque<\/h1>/);
  assert.doesNotMatch(html, /hero-sub|map-tag/); // hero épuré : nom + ATK/DEF
  assert.match(html, /data-camp="atk"><span class="hero-stat-val num">48<\/span><span class="hero-stat-lbl">ATK/);
  assert.match(html, /data-camp="def"><span class="hero-stat-val num">52<\/span>/);
  assert.match(html, /R6S Gemi Tactics/);
  assert.match(html, /période non précisée/);
  assert.doesNotMatch(html, /<p>(?!<)/);
});

test('heroTags : hors pool pro, pas de nouveauté, compos à venir', () => {
  assert.deepEqual(heroTags(real.find(m => m.slug === 'kanal'), season), ['4 bombsites', 'Hors pool pro']);
  assert.deepEqual(heroTags({ ...real.find(m => m.slug === 'kanal'), sites: [], compos: { def: [], atk: [] } }, season), ['Hors pool pro', 'Compos à venir']);
  assert.deepEqual(heroTags(real.find(m => m.slug === 'villa'), season), ['3 bombsites', 'Pool pro']);
  const sans = renderHero({ ...full, visuel: 'javascript:alert(1)', equilibre: null }, season);
  assert.match(sans, /map-hero sans-visuel/);
  assert.doesNotMatch(sans, /javascript|hero-stats/);
});


/** Compos réellement visibles : non masquées ET dans le panneau de bombsite affiché. */
const compoVisibles = html => html.split('<div class="site-panel"').slice(1)
  .filter(p => !/^[^>]* hidden/.test(p))
  .flatMap(p => (p.match(/<article class="compo"[^>]*>/g) ?? []).filter(a => !/ hidden/.test(a)));

/* ── Onglets Compos | Plan | Strats ── */

test('onglets sous le hero : Compos | Plan (role=tab) + Strats ↗ vers map.strats, nouvel onglet, « Discord OLYCITY »', () => {
  const html = renderMapTool(bank, operators, { season });
  const tabs = section(html, /<div class="vue-tabs"[\s\S]*?<\/div>/);
  assert.match(tabs, /role="tablist" aria-label="Vue"/);
  assert.match(tabs, /id="vue-compos" aria-controls="panel-compos" aria-selected="true" tabindex="0">Compos</);
  assert.match(tabs, /id="vue-plan" aria-controls="panel-plan" aria-selected="false" tabindex="-1">Plan</);
  assert.doesNotMatch(tabs, /<a /, 'le lien externe n’est pas un onglet');
  const strats = section(html, /<a class="vue-tab vue-strats"[\s\S]*?<\/a>/);
  assert.match(strats, /href="https:\/\/strats\.olycity\.fr\/#bank" target="_blank" rel="noopener noreferrer"/);
  assert.match(strats, /Strats <span aria-hidden="true">↗<\/span><\/a>/);
  assert.match(strats, /Discord OLYCITY/); // dans l'aria-label
  assert.match(strats, /aria-label="Strats de Banque sur strats\.olycity\.fr \(nouvel onglet/);
  assert.match(html, /<div class="vue-panel" role="tabpanel" id="panel-compos" aria-labelledby="vue-compos">/);
  assert.match(html, /<div class="vue-panel" role="tabpanel" id="panel-plan" aria-labelledby="vue-plan" hidden>/);
  const plan = renderMapTool(bank, operators, { season, vue: 'plan' });
  assert.match(plan, /id="panel-compos" aria-labelledby="vue-compos" hidden>/);
  assert.match(plan, /id="vue-plan" aria-controls="panel-plan" aria-selected="true"/);
});

test('strats : lien par map, repli sur https://strats.olycity.fr/ si null ou non sûr', () => {
  real.filter(m => m.strats).forEach(m => assert.equal(stratsUrl(m), m.strats, m.slug));
  assert.equal(stratsUrl(real.find(m => m.slug === 'calypso-casino')), STRATS_HOME);
  assert.equal(stratsUrl({ strats: 'javascript:alert(1)' }), STRATS_HOME);
  const casino = renderMapTool(real.find(m => m.slug === 'calypso-casino'), operators, { season });
  assert.match(casino, /<a class="vue-tab vue-strats" href="https:\/\/strats\.olycity\.fr\/"/);
  assert.match(casino, /aria-label="Strats du groupe sur strats\.olycity\.fr/);
});

/* ── Onglet Compos ── */

test('variantes Défense / Attaque (aria-pressed), onglets de bombsite (aria), une seule compo visible', () => {
  const html = renderCompos(bank, operators);
  assert.match(html, /<div class="variantes" role="group" aria-label="Camp"><button type="button" class="variante" data-camp="def" aria-pressed="true">Défense<\/button><button type="button" class="variante" data-camp="atk" aria-pressed="false">Attaque<\/button><\/div>/);
  const tabs = html.match(/<button type="button" role="tab" class="site-tab"[^>]*>/g);
  assert.equal(tabs.length, 3);
  tabs.forEach((t, i) => {
    assert.match(t, new RegExp(`aria-controls="site-panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"`));
  });
  assert.match(html, /role="tablist" aria-label="Bombsite"/);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 3);
  const articles = html.match(/<article class="compo"[^>]*>/g);
  assert.equal(articles.length, 6);
  assert.deepEqual(compoVisibles(html), ['<article class="compo" data-camp="def" data-stack="2" data-site="0">']);
  const panels = html.match(/<div class="site-panel"[^>]*>/g);
  assert.equal(panels.filter(p => !/ hidden/.test(p)).length, 1);
});

test('variante Attaque et bombsite choisis par l’état ; état invalide → valeurs par défaut', () => {
  const html = renderCompos(bank, operators, { camp: 'atk', site: 2 });
  assert.match(html, /data-camp="atk" aria-pressed="true"/);
  assert.deepEqual(compoVisibles(html), ['<article class="compo" data-camp="atk" data-stack="2" data-site="2">']);
  assert.match(html, /id="site-tab-2" aria-controls="site-panel-2" aria-selected="true"/);
  assert.match(html, /<section class="comp-card" aria-labelledby="h-compo" data-camp="atk">/);
  const bad = renderCompos(bank, operators, { camp: 'x', site: 9 });
  assert.match(bad, /data-camp="def" aria-pressed="true"/);
  assert.match(bad, /id="site-tab-0" aria-controls="site-panel-0" aria-selected="true"/);
});

test('carte de compo : titre court + « Choix OLYCITY » + sélecteur, BANS du camp joué (on bannit le camp adverse, 1 par round) puis PICKS', () => {
  const html = renderCompos(bank, operators, { season });
  const card = section(html, /<section class="comp-card"[\s\S]*?<\/section>/);
  assert.match(card, /<h2 class="comp-name sr-only" id="h-compo">Compos<\/h2><div class="stack"/);
  assert.doesNotMatch(card, /Choix OLYCITY/);
  assert.doesNotMatch(card, /Ranked · recommandée/);
  const blocs = card.match(/<div class="ban-bloc" data-camp="(?:def|atk)"[^>]*>[\s\S]*?<\/p><\/div>/g);
  assert.equal(blocs.length, 2, 'un bloc par camp joué');
  const [def, atk] = blocs;
  assert.doesNotMatch(def.split('>')[0], / hidden/, 'défense visible par défaut');
  assert.match(atk.split('>')[0], / hidden/, 'attaque masquée');
  // En défense, on bannit des attaquants : les 3 choix OLYCITY de la map, dans l'ordre, tels quels.
  assert.equal((def.match(/<li class="ban" data-camp="atk">/g) ?? []).length, 3);
  assert.doesNotMatch(def, /<li class="ban" data-camp="def">/);
  const ordre = bloc => [...bloc.matchAll(/class="badge badge-ban" src="assets\/agents\/(\w+)\.webp"/g)].map(m => m[1]);
  assert.deepEqual(ordre(def), bank.bans.atk);
  assert.deepEqual(bank.bans.atk, ['solidsnake', 'ace', 'thermite']);
  assert.doesNotMatch(def, /ban-info/); // choix OLYCITY : pas d'étiquette répétée
  assert.doesNotMatch(def, /des parties/, 'pas de complément par les taux : la liste OLYCITY est complète');
  assert.match(def, /<p class="bans-regle">1 ban par round, cumulés jusqu'au changement de côté\. En face, les plus bannis : Mira/);
  assert.doesNotMatch(def, /tout repart à zéro|garde leurs remplaçants/, 'règle en une ligne');
  // En attaque, on bannit des défenseurs.
  assert.equal((atk.match(/<li class="ban" data-camp="def">/g) ?? []).length, 3);
  assert.deepEqual(ordre(atk), ['mira', 'kaid', 'bandit'], 'Banque en attaque : Mira avant tout');
  assert.match(atk, /les plus bannis : Solid Snake \(<span class="num">53 %<\/span>\) et Ace/);
  // Source des taux affichés une seule fois (même page Ubisoft pour les deux camps).
  assert.equal((atk.match(/y11s4-designers-notes/g) ?? []).length, 1);
  assert.doesNotMatch(card, /aux deux équipes/);
  assert.ok(card.indexOf('comp-bans') < card.indexOf('<h3 class="comp-label">Picks</h3>'), 'BANS avant PICKS');
  assert.match(html, /<details class="notes"><summary>/);
  assert.ok(html.indexOf('</section>') < html.indexOf('<details class="notes"'), 'notes sous la carte');
  const enAtk = renderCompos(bank, operators, { season, camp: 'atk' });
  assert.match(enAtk, /<div class="ban-bloc" data-camp="atk">/);
});

/* ── On est 2 · 3 · 5 ── */

const bankDef1Reel = bank.compos.def.find(c => c.site === 'Bureau du PDG / Salon de direction');
/** Même compo sans ses conseils (les tests de picks ne dépendent pas des données de conseils). */
const { conseils: _c, ...bankDef1 } = bankDef1Reel;
const ordreAffiche = html => [...section(html, /<ol class="picks[\s\S]*?<\/ol>/).matchAll(/class="badge badge-agent" src="assets\/agents\/(\w+)\.webp"/g)].map(x => x[1]);

test('sélecteur « On est 2 · 3 · 5 » : groupe étiqueté, boutons aria-pressed, défaut 2, valeur invalide → 2', () => {
  const html = renderCompos(bank, operators, { season });
  const stack = section(html, /<div class="stack"[\s\S]*?<\/div>/);
  assert.match(stack, /role="group" aria-labelledby="stack-label"><span class="stack-label" id="stack-label">On est<\/span>/);
  const btns = stack.match(/<button[^>]*>\d<\/button>/g);
  assert.deepEqual(btns, [
    '<button type="button" class="stack-btn" data-stack="2" aria-pressed="true" aria-label="2 joueurs">2</button>',
    '<button type="button" class="stack-btn" data-stack="3" aria-pressed="false" aria-label="3 joueurs">3</button>',
    '<button type="button" class="stack-btn" data-stack="5" aria-pressed="false" aria-label="5 joueurs">5</button>']);
  for (const v of [undefined, null, 4, '9', 'x']) assert.equal(stackValide(v), 2, String(v));
  assert.equal(stackValide('3'), 3);
  assert.equal(stackValide(5), 5);
  assert.match(renderCompos(bank, operators, { season, stack: 5 }), /data-stack="5" aria-pressed="true"/);
  assert.match(renderCompos(bank, operators, { season, stack: 4 }), /data-stack="2" aria-pressed="true"/);
  assert.equal((renderMapTool(bank, operators, { season, stack: 3 }).match(/data-stack="3" aria-pressed="true"/g) ?? []).length, 1);
});

test('à 2 et 3 : nos N premiers picks dans l’ordre de priorite (rang, remplaçants), les autres en petit', () => {
  assert.deepEqual(bankDef1.priorite, ['bandit', 'wamai', 'castle', 'mira', 'mozzie']);
  for (const n of [2, 3]) {
    const html = renderCompo(bankDef1, 'def', operators, '1er', { stack: n });
    assert.match(html, new RegExp(`<article class="compo" data-camp="def" data-stack="${n}">`));
    assert.match(html, new RegExp(`<ol class="picks picks-${n}" aria-label="Nos ${n} picks, du plus important au moins important">`));
    assert.deepEqual(ordreAffiche(html), bankDef1.priorite.slice(0, n));
    assert.equal((html.match(/class="alt-label">Si banni</g) ?? []).length, n, 'remplaçants gardés');
    for (let i = 1; i <= n; i++) assert.match(html, new RegExp(`<span class="pick-rang num">${i}</span>`));
    const reste = section(html, /<div class="reste">[\s\S]*?<\/div>/);
    assert.match(reste, /<span class="reste-label">Les randoms complètent<\/span>/);
    assert.deepEqual([...reste.matchAll(/assets\/agents\/(\w+)\.webp" alt="([^"]+)"/g)].map(x => x[1]), bankDef1.priorite.slice(n));
    assert.ok(html.indexOf('class="picks') < html.indexOf('class="reste"'));
    assert.doesNotMatch(html, /class="randoms"|class="conseil"/, 'sans conseils : rien');
  }
});

test('à 5 : la compo complète, dans l’ordre des données, sans rang, sans liste des randoms', () => {
  const html = renderCompo(bankDef1, 'def', operators, '1er', { stack: 5 });
  assert.match(html, /data-stack="5"/);
  assert.deepEqual(ordreAffiche(html), bankDef1.agents.map(a => a.id));
  assert.doesNotMatch(html, /pick-rang|class="conseil"|class="reste"|aria-label="Nos/);
  assert.equal(renderCompo(bankDef1, 'def', operators, '1er'), html, 'défaut de renderCompo = 5');
});

test('« Le round » : liste cumulée sous les picks (2 → ligne 2 ; 3 → 2 + 3 ; 5 → 2 + 3 + 5), échappée ; rien si tout est vide', () => {
  const conseils = { 2: 'Duo : <Bandit> tient le mur.', 3: 'Wamai joue le couloir.', 5: 'Castle au Lounge.' };
  const c = { ...bankDef1, conseils };
  const liste = html => [...section(html, /<div class="conseil">[\s\S]*?<\/div>/).matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => x[1]);
  const h2 = renderCompo(c, 'def', operators, '1er', { stack: 2 });
  assert.ok(h2.includes('<div class="conseil"><strong class="conseil-label">Le round</strong><ul class="conseil-liste"><li>Duo : &lt;Bandit&gt; tient le mur.</li></ul></div>'));
  assert.ok(h2.indexOf('class="picks') < h2.indexOf('class="conseil"'));
  assert.equal((h2.match(/class="conseil"/g) ?? []).length, 1);
  assert.match(h2, /Les randoms complètent/);
  assert.deepEqual(liste(renderCompo(c, 'def', operators, '1er', { stack: 3 })), ['Duo : &lt;Bandit&gt; tient le mur.', 'Wamai joue le couloir.']);
  assert.deepEqual(liste(renderCompo(c, 'def', operators, '1er', { stack: 5 })), ['Duo : &lt;Bandit&gt; tient le mur.', 'Wamai joue le couloir.', 'Castle au Lounge.']);
  // Une ligne vide est sautée, les autres restent dans l'ordre.
  const trou = { ...bankDef1, conseils: { 2: '', 3: 'Seulement le 3e.', 5: '  ' } };
  assert.doesNotMatch(renderCompo(trou, 'def', operators, '1er', { stack: 2 }), /class="conseil"|Le round/, 'vide à 2 : ni boîte ni texte');
  assert.deepEqual(liste(renderCompo(trou, 'def', operators, '1er', { stack: 5 })), ['Seulement le 3e.']);
  assert.doesNotMatch(renderCompo({ ...bankDef1, conseils: { 2: '   ' } }, 'def', operators, '1er', { stack: 2 }), /conseil/);
  assert.doesNotMatch(renderCompo(bankDef1, 'def', operators, '1er', { stack: 2 }), /conseil/);
});

test('conseilsCumules : lignes 2..N remplies, dans l’ordre, nettoyées', () => {
  const cs = { 2: ' a ', 3: 'b', 5: 'c' };
  assert.deepEqual(conseilsCumules(cs, 2), ['a']);
  assert.deepEqual(conseilsCumules(cs, 3), ['a', 'b']);
  assert.deepEqual(conseilsCumules(cs, 5), ['a', 'b', 'c']);
  assert.deepEqual(conseilsCumules({ 5: 'c' }, 3), []);
  assert.deepEqual(conseilsCumules(undefined, 5), []);
});

test('Bank Casiers attaque : les vrais conseils s’empilent à 2, 3 et 5', () => {
  const c = bank.compos.atk.find(x => x.site === 'Casiers / Vidéosurveillance');
  for (const [k, attendu] of [[2, 1], [3, 2], [5, 3]]) {
    const html = renderCompo(c, 'atk', operators, 'SS', { stack: k });
    assert.equal((section(html, /<ul class="conseil-liste">[\s\S]*?<\/ul>/).match(/<li>/g) ?? []).length, attendu, `stack ${k}`);
  }
});

test('compo sans priorite valide : repli sur la compo complète même à 2', () => {
  for (const priorite of [undefined, ['x'], [...bankDef1.priorite.slice(0, 4), 'bandit']]) {
    const html = renderCompo({ ...bankDef1, priorite }, 'def', operators, '1er', { stack: 2 });
    assert.match(html, /data-stack="5"/);
    assert.equal(ordreAffiche(html).length, 5);
  }
});

test('à 2 / 3 / 5 sur les 15 maps : chaque compo rend ses N premiers picks, la liste des randoms à 2 / 3, plus de ligne randoms', () => {
  for (const m of real) for (const camp of ['def', 'atk']) for (const c of m.compos[camp]) for (const n of [2, 3, 5]) {
    const html = renderCompo(c, camp, operators, undefined, { stack: n });
    assert.deepEqual(ordreAffiche(html), n === 5 ? c.agents.map(a => a.id) : c.priorite.slice(0, n), `${m.slug} ${camp} ${c.site} ${n}`);
    assert.equal(/class="reste"/.test(html), n < 5);
    assert.doesNotMatch(html, /class="randoms"/);
    assert.equal(/class="conseil"/.test(html), conseilsCumules(c.conseils, n).length > 0);
    assert.equal((section(html, /<ul class="conseil-liste">[\s\S]*?<\/ul>/).match(/<li>/g) ?? []).length, conseilsCumules(c.conseils, n).length);
  }
});

test('renderCompo : 5 grandes cartes d’agent (poste en pastille, badge alt = nom, nom, rôle) avec « Si banni » visible', () => {
  const html = renderCompo(compoDef, 'def', operators);
  assert.equal((html.match(/<li class="pick" data-camp="def">/g) ?? []).length, 5);
  compoDef.agents.forEach(a => {
    const op = operators.find(o => o.id === a.id);
    assert.match(html, new RegExp(`<span class="pick-poste">${re(a.poste)}</span>\\s*<button type="button" class="pick-portrait pick-ban" data-ban="${a.id}" aria-pressed="false" aria-label="Marquer ${re(op.nom)} comme banni"[^>]*><img class="badge badge-agent" src="assets/agents/${a.id}\\.webp" alt="${re(op.nom)}"[^>]*loading="lazy"`), a.id);
    assert.ok(html.includes(`<strong class="pick-nom" aria-hidden="true">${op.nom}</strong><span class="pick-role">`), `nom ${a.id}`);
    const alt = nom(a.alt[0]);
    assert.ok(html.includes(`alt="${alt}"`), `badge du remplaçant ${alt}`);
    assert.ok(html.includes(`>${alt}</span>`), `nom visible du remplaçant ${alt}`);
  });
  assert.equal((html.match(/class="alt-label">Si banni</g) ?? []).length, 5);
  assert.doesNotMatch(html, / hidden/);
  assert.match(renderCompo(compoDef, 'def', operators, undefined, { hidden: true }), /<article [^>]* hidden>/);
});

test('compos : l’étage du bombsite est affiché (titre de compo et onglet)', () => {
  const html = renderCompos(full, operators);
  assert.match(html, /<p class="compo-titre sr-only"><span class="compo-camp">Défense<\/span> <span class="compo-lieu"><span class="compo-etage">RDC<\/span> Coffre<\/span>/);
  assert.match(html, /<span class="site-etage">RDC<\/span><span class="site-nom">Coffre<\/span>/);
  assert.doesNotMatch(renderCompo(compoDef, 'def', operators), /compo-etage/);
});

test('compos : bombsite sans compo pour un camp → message ; un seul camp → pas de variantes', () => {
  const html = renderCompos({ ...full, compos: { def: [compoDef], atk: [] } }, operators);
  assert.doesNotMatch(html, /class="variantes"/);
  assert.equal((html.match(/role="tab"/g) ?? []).length, 1);
  const deux = renderCompos({ ...full, compos: { def: [compoDef], atk: [{ ...compoAtk, site: 'Autre' }] } }, operators);
  assert.equal((deux.match(/role="tab"/g) ?? []).length, 2);
  assert.match(deux, /Pas de compo attaque pour ce bombsite/);
  assert.match(deux, /Pas de compo défense pour ce bombsite/);
});

test('bans des 12 maps : 3 choix OLYCITY par camp rendus tels quels ; un ban peut aussi être dans nos picks', () => {
  let banEtPick = 0;
  for (const m of real) {
    for (const camp of ['def', 'atk']) {
      const cible = camp === 'def' ? 'atk' : 'def';
      if (!(m.bans?.[cible] ?? []).length) continue;
      const html = renderCompos(m, operators, { season, camp });
      const bloc = section(html, new RegExp(`<div class="ban-bloc" data-camp="${camp}">[\\s\\S]*?<\\/p><\\/div>`));
      const ordre = [...bloc.matchAll(/class="badge badge-ban" src="assets\/agents\/(\w+)\.webp" alt="([^"]+)"/g)];
      assert.deepEqual(ordre.map(x => x[1]), m.bans[cible], `${m.slug} ${camp}`);
      ordre.forEach(x => assert.equal(x[2], nom(x[1]), `${m.slug} ${x[1]}`));
      const picks = section(html, /<div class="comp-picks">[\s\S]*<\/section>/);
      for (const id of m.bans[camp] ?? []) if (picks.includes(`assets/agents/${id}.webp`)) banEtPick += 1;
    }
  }
  assert.ok(banEtPick > 0, 'nos bans peuvent viser des agents de nos propres compos');
});

test('bans : liste de la map incomplète → complément par les taux Ubisoft (avec %), sans doublon', () => {
  const un = { ...full, bans: { atk: ['thermite'], def: ['mira'], origine: 'OLYCITY' } };
  const def = section(renderCompos(un, operators, { season }), /<div class="ban-bloc" data-camp="def"[\s\S]*?<\/p><\/div>/);
  const ordre = [...def.matchAll(/assets\/agents\/(\w+)\.webp/g)].map(x => x[1]);
  assert.deepEqual(ordre, ['thermite', 'solidsnake', 'ace']);
  assert.doesNotMatch(def, /Choix OLYCITY/);
  assert.match(def, /alt="Solid Snake"[\s\S]*?53 %<\/span> des parties/);
  const trop = { ...full, bans: { atk: ['ace', 'ace', 'ram', 'thermite', 'fuze'], def: ['mira'], origine: 'OLYCITY' } };
  const t = section(renderCompos(trop, operators, { season }), /<div class="ban-bloc" data-camp="def"[\s\S]*?<\/p><\/div>/);
  assert.deepEqual([...t.matchAll(/assets\/agents\/(\w+)\.webp/g)].map(x => x[1]), ['ace', 'ram', 'thermite']);
});

test('map sans compo ni ban : message, notes dépliées, pas de carte vide', () => {
  for (const slug of ['kanal', 'outback', 'calypso-casino']) {
    const vide = { ...real.find(m => m.slug === slug), sites: [], compos: { def: [], atk: [] }, bans: { atk: [], def: [] } };
    const html = renderCompos(vide, operators);
    assert.match(html, /Pas encore de compo pour cette map\./, slug);
    assert.match(html, /<details class="notes" open>/, slug);
    assert.doesNotMatch(html, /comp-card|variantes|role="tab"/, slug);
  }
});

test('le texte est échappé partout (nom, notes, sites)', () => {
  const html = renderMapTool({ ...full, nom: '<img src=x onerror=alert(1)>', sites: [{ etage: 'rdc', nom: '<b>x</b>' }] }, operators, { season });
  assert.match(html, /&lt;b&gt;le hall&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>le hall|<img src=x|<b>x<\/b>/);
});

test('chiffres : source et période dans le même bloc (équilibre, bans sourcés)', () => {
  const html = renderMapTool(full, operators, { season });
  const stats = section(html, /<div class="hero-stats"[\s\S]*?<\/div>\s*<\/div>/);
  assert.match(stats, /Y11S3 · Platine\+/);
  assert.match(stats, /<a href="https:\/\/example\.com\/stats"[^>]*>Ubisoft Stats<\/a>/);
  const bans = section(html, /<div class="comp-bans">[\s\S]*?<\/p><\/div>/);
  assert.match(bans, /<a href="https:\/\/example\.com\/bans"[^>]*>Ubisoft<\/a> <span class="periode">· Y11S3/);
});

/* ── Onglet Plan ── */

test('plan : étages en onglets (premier avec bombsite sélectionné), un plan par étage, bombsites listés', () => {
  const html = renderPlan(bank);
  const tabs = html.match(/<button type="button" role="tab" class="etage-btn[^>]*>/g);
  assert.equal(tabs.length, 4);
  // Sous-sol porte un bombsite et vient en premier.
  assert.match(tabs[0], /aria-selected="true" tabindex="0"/);
  assert.match(html, /role="tablist" aria-label="Étages"/);
  const panels = html.match(/<figure class="plan-vue" role="tabpanel"[^>]*>/g);
  assert.equal(panels.length, 4);
  assert.equal(panels.filter(p => !/ hidden/.test(p)).length, 1);
  assert.match(html, /<img class="plan-img" src="assets\/plans\/bank-ss\.webp" alt="Plan officiel Ubisoft : Sous-sol"/);
  assert.match(html, /<img class="plan-img" src="assets\/plans\/bank-1\.webp"[^>]*loading="lazy"/);
  const sites = html.match(/<button type="button" class="plan-site" data-etage="\d">/g);
  assert.equal(sites.length, 3);
  assert.match(html, /data-etage="2"><span class="site-etage">1er<\/span><span class="site-nom">Bureau du PDG \/ Salon de direction<\/span>/);
  assert.match(renderPlan(bank, { etage: 1 }), /id="etage-1" aria-controls="etage-panel-1" aria-selected="true"/);
  assert.match(renderPlan({ ...full, etages: [] }), /Plan non disponible/);
});

test('legendeEtage : bombsites de l’étage, « pas à cet étage », ou map sans bombsites renseignés', () => {
  const rdc = { id: 'rdc', label: 'RDC' };
  const un = { id: '1', label: '1er étage' };
  assert.match(legendeEtage(full, rdc), /Bombsite : Coffre/);
  assert.match(legendeEtage(full, un), /Pas de bombsite à cet étage/);
  for (const e of [rdc, un]) assert.match(legendeEtage({ ...full, sites: [] }, e), /Bombsites non renseignés pour cette map/);
  for (const slug of ['kanal', 'outback', 'calypso-casino']) {
    const m = real.find(x => x.slug === slug);
    for (const e of m.etages) assert.match(legendeEtage({ ...m, sites: [] }, e), /Bombsites non renseignés pour cette map/, `${slug} ${e.id}`);
  }
  const casino = real.find(x => x.slug === 'calypso-casino');
  assert.match(legendeEtage(casino, { id: 'rdc', label: 'RDC' }), /Blackjack \/ Poker · Bar \/ Salle des paris/);
  assert.match(legendeEtage(real.find(x => x.slug === 'outback'), { id: 'toit', label: 'Toit' }), /Pas de bombsite à cet étage/);
  assert.doesNotMatch(legendeEtage({ sites: [{ etage: 'rdc', nom: '<b>x</b>' }] }, { id: 'rdc', label: '<i>' }), /<b>|<i>/);
  const fort = real.find(x => x.slug === 'fortress');
  assert.match(legendeEtage(fort, { id: '1', label: '1er' }), /Bureau du commandant \/ Salle de bains · Dortoir \/ Salle de jeux/);
  assert.match(legendeEtage(fort, { id: 'rdc', label: 'RDC' }), /Salle d&#39;attente \/ Cafétéria/);
});

test('outil : rendu des 15 maps sans erreur, un seul h1, ids uniques', () => {
  for (const m of real) {
    const html = renderMapTool(m, operators, { season });
    assert.equal((html.match(/<h1/g) ?? []).length, 1, m.slug);
    const ids_ = [...html.matchAll(/ id="([^"]+)"/g)].map(x => x[1]);
    assert.equal(new Set(ids_).size, ids_.length, `${m.slug} : id en double`);
    // Toute référence aria pointe vers un id présent.
    for (const [, ref] of html.matchAll(/aria-(?:controls|labelledby)="([^"]+)"/g)) assert.ok(ids_.includes(ref), `${m.slug} : ${ref}`);
  }
});

test('changer de bombsite montre la compo du camp choisi (pas seulement celle du 1er site)', () => {
  for (const camp of ['def', 'atk']) {
    const html = renderCompos(bank, operators, { camp, site: 0 });
    const panels = html.split('class="site-panel"').slice(1);
    assert.ok(panels.length >= 2, 'plusieurs bombsites');
    panels.forEach((p, i) => {
      const visibles = [...p.matchAll(/<(?:article class="compo"|p class="compo-absente") data-camp="(atk|def)"[^>]*?(hidden)?>/g)]
        .filter(m => !m[0].includes(' hidden')).map(m => m[1]);
      assert.deepEqual(visibles, [camp], `bombsite ${i} en ${camp}`);
    });
  }
});

/* ── Barre collante et plan différé ── */

test('renderControles : camp + bombsites hors de la carte ; renderCompos({ controles: false }) ne les répète pas', async () => {
  const { renderControles, etatCompos, sitesCompos } = await import('../js/render-map.mjs');
  const ctrl = renderControles(bank, { camp: 'atk', site: 1 });
  assert.match(ctrl, /^<div class="compos-controles" data-camp="atk">/);
  assert.match(ctrl, /data-camp="atk" aria-pressed="true"/);
  assert.match(ctrl, /id="site-tab-1" aria-controls="site-panel-1" aria-selected="true"/);
  const sans = renderCompos(bank, operators, { camp: 'atk', site: 1, controles: false });
  assert.doesNotMatch(sans, /compos-controles|class="variante"|class="site-tab"/);
  assert.match(sans, /<div class="site-panel" role="tabpanel" id="site-panel-1" aria-labelledby="site-tab-1">/);
  assert.equal(sitesCompos(bank).length, 3);
  assert.deepEqual(etatCompos(bank, { camp: 'zz', site: 7 }), { camp: 'def', site: 0, nSites: 3 });
  assert.doesNotMatch(renderMapTool(bank, operators, { season, controles: false }), /compos-controles/);
});

test('plan différé : onglet Plan caché → aucune image chargée (data-src), visible → src', () => {
  const cache = renderMapTool(bank, operators, { season });
  assert.doesNotMatch(cache, /<img class="plan-img" src=/);
  assert.equal((cache.match(/<img class="plan-img" data-src="assets\/plans\//g) ?? []).length, 4);
  const plan = renderMapTool(bank, operators, { season, vue: 'plan' });
  assert.equal((plan.match(/<img class="plan-img" src="assets\/plans\//g) ?? []).length, 4);
  assert.doesNotMatch(plan, /data-src/);
});

test('défense : ligne Mute/Ace seulement quand Mute est dans nos picks', async () => {
  const { renderCompo } = await import('../js/render-map.mjs');
  const ops = [{ id: 'mute', nom: 'Mute', camp: 'def' }, { id: 'kaid', nom: 'Kaid', camp: 'def' }];
  const compo = { site: 'X', agents: [{ id: 'mute' }, { id: 'kaid' }], priorite: ['kaid', 'mute'] };
  assert.match(renderCompo(compo, 'def', ops, '', { stack: 5 }), /bannissez Ace/);
  assert.doesNotMatch(renderCompo({ ...compo, agents: [{ id: 'kaid' }], priorite: ['kaid'] }, 'def', ops, '', { stack: 5 }), /bannissez Ace/);
  assert.doesNotMatch(renderCompo(compo, 'atk', ops, '', { stack: 5 }), /bannissez Ace/);
});

test('défense : ligne Mute et « Le round » dans un seul bloc .conseils (pas de superposition)', async () => {
  const { renderCompo } = await import('../js/render-map.mjs');
  const ops = [{ id: 'mute', nom: 'Mute', camp: 'def' }, { id: 'kaid', nom: 'Kaid', camp: 'def' }];
  const compo = { site: 'X', agents: [{ id: 'mute' }, { id: 'kaid' }], priorite: ['mute', 'kaid'], conseils: { '2': 'Mute tient la trappe.' } };
  const html = renderCompo(compo, 'def', ops, '', { stack: 2 });
  assert.equal((html.match(/class="conseils"/g) || []).length, 1);
  assert.match(html, /class="conseils"><p class="conseil conseil-mute">.*<div class="conseil">/s);
});

test('bannis : le 1er remplaçant libre prend le rang du titulaire banni ; conseils qui le nomment retirés', async () => {
  const { compoEffective, nommeAgent, renderCompo, renderBannis } = await import('../js/render-map.mjs');
  const ops = [['bandit', 'Bandit'], ['mute', 'Mute'], ['kaid', 'Kaid'], ['wamai', 'Wamai'], ['jager', 'Jäger'], ['castle', 'Castle'], ['mira', 'Mira'], ['maestro', 'Maestro'], ['mozzie', 'Mozzie'], ['solidsnake', 'Solid Snake']]
    .map(([id, nom]) => ({ id, nom, camp: 'def', role: 'r' }));
  const compo = {
    site: 'PDG', agents: [
      { id: 'bandit', poste: 'Anti-brèche', alt: ['mute', 'kaid'] }, { id: 'wamai', poste: 'Anti-projectiles', alt: ['jager'] },
      { id: 'castle', poste: 'Soutien', alt: [] }, { id: 'mira', poste: 'Ancre', alt: ['maestro'] }, { id: 'mozzie', poste: 'Info', alt: ['mute'] }],
    priorite: ['bandit', 'wamai', 'castle', 'mira', 'mozzie'],
    conseils: { 2: 'Bandit tient Ascenseur 2F. Wamai tient le couloir sud.', 3: 'Castle barricade.', 5: 'Mira sur le mur.' },
  };
  // Rien de banni : identique aux titulaires.
  assert.deepEqual([...compoEffective(compo, []).values()].map(e => e.id), ['bandit', 'wamai', 'castle', 'mira', 'mozzie']);
  // Bandit banni : Mute prend le rang 1 ; Mozzie (moins prioritaire) ne peut plus prendre Mute.
  const e = compoEffective(compo, ['bandit']);
  assert.deepEqual(e.get('bandit'), { id: 'mute', poste: 'Anti-brèche', alt: ['kaid'], remplace: 'bandit' });
  assert.deepEqual(e.get('mozzie').alt, []);
  // Bandit et Mute bannis : Kaid. Tout banni : pick vide.
  assert.equal(compoEffective(compo, ['bandit', 'mute']).get('bandit').id, 'kaid');
  assert.equal(compoEffective(compo, ['bandit', 'mute', 'kaid']).get('bandit').id, null);
  // Noms : mot entier, dernier mot d'un nom composé, accents.
  assert.ok(nommeAgent('Snake passe par Laundry', 'Solid Snake'));
  assert.ok(nommeAgent('Jäger tient', 'Jäger'));
  assert.ok(!nommeAgent('Miraculeux', 'Mira'));
  // Rendu à 2 : Mute en 1, « À la place de Bandit », la phrase qui nomme Bandit disparaît, la ligne Mute apparaît.
  const html = renderCompo(compo, 'def', ops, undefined, { stack: 2, bannis: ['bandit'] });
  assert.match(html, /data-ban="mute"/);
  assert.match(html, /À la place de Bandit/);
  assert.doesNotMatch(html, /Bandit tient/);
  assert.match(html, /conseil-mute/);
  assert.match(html, /Sinon, Kaid\./); // Bandit banni : on ne le propose plus
  // Randoms : Mira bannie → Maestro dans « Les randoms complètent ».
  const html2 = renderCompo(compo, 'def', ops, undefined, { stack: 2, bannis: ['mira'] });
  assert.match(html2, /class="reste-ban" data-ban="maestro"/);
  assert.doesNotMatch(html2, /data-ban="mira"/);
  // Tout banni pour un poste : carte « Plus de remplaçant ».
  assert.match(renderCompo(compo, 'def', ops, undefined, { stack: 2, bannis: ['bandit', 'mute', 'kaid'] }), /Plus de remplaçant/);
  // Bande des bannis : un bouton d'annulation par agent + Tout effacer ; vide si aucun.
  assert.equal(renderBannis([], ops), '');
  const bande = renderBannis(['mira', 'kaid'], ops);
  assert.equal((bande.match(/class="banni"/g) ?? []).length, 2);
  assert.match(bande, /Annuler le ban de Mira/);
  assert.match(bande, /bannis-effacer/);
});

test('équipe : bande « Qui joue ? » (rank, présent/absent) et « joué par » sur nos picks', async () => {
  const { renderCompo, renderJoueurs } = await import('../js/render-map.mjs');
  const ops = [['bandit', 'Bandit'], ['wamai', 'Wamai'], ['castle', 'Castle']].map(([id, nom]) => ({ id, nom, camp: 'def', role: 'r' }));
  const compo = { site: 'X', agents: [{ id: 'bandit', poste: 'A', alt: [] }, { id: 'wamai', poste: 'B', alt: [] }, { id: 'castle', poste: 'C', alt: [] }], priorite: ['bandit', 'wamai', 'castle'] };
  const sky = { alias: 'Sky', rank: { solo: { rank: 30, points: 4200 }, flex: { rank: 21, points: 3035 } }, ops: { wamai: { rounds: 40, kd: 1.1 } } };
  const lia = { alias: 'Lia', rank: { solo: null, flex: null }, ops: { bandit: { rounds: 12, kd: 0.9 } } };
  assert.equal(renderJoueurs(null), '');
  const bande = renderJoueurs({ maj: '2026-12-12T05:00:00Z', joueurs: [sky, lia] }, ['Lia']);
  assert.match(bande, /data-joueur="Sky" aria-pressed="true"[^>]*><svg class="rank-ico" data-palier="5" data-div="V"[^>]*aria-hidden="true"[\s\S]*?>V<\/text><\/svg><span class="joueur-nom">Sky<\/span><span class="joueur-rank" data-palier="5">Platine V<\/span>/);
  assert.match(bande, /data-joueur="Lia" aria-pressed="false"/);
  assert.doesNotMatch(bande, /Émeraude/, 'rank Flex affiché, pas le Solo/Duo même meilleur');
  assert.match(bande, /Rank Flex et stats classé/);
  const { libelleRank } = await import('../js/render-map.mjs');
  assert.equal(libelleRank({ rank: 0, matchs: 4 }), 'En placement (4 matchs)');
  assert.equal(libelleRank({ rank: 0, matchs: 1 }), 'En placement (1 match)');
  assert.equal(libelleRank({ rank: 0, matchs: 0 }), 'Non classé');
  assert.equal(libelleRank({ rank: 0 }), 'Non classé');
  assert.equal(libelleRank({ rank: 21, matchs: 25 }), 'Platine V');
  const html = renderCompo(compo, 'def', ops, undefined, { stack: 2, joueurs: [sky, lia] });
  assert.match(html, /pick-qui-nom">Sky<\/span> <span class="num">40<\/span> rounds · K\/D 1,1/);
  assert.match(html, /pick-qui-nom">Lia</);
  assert.doesNotMatch(renderCompo(compo, 'def', ops, undefined, { stack: 2 }), /pick-qui/);
});

test('repères : endroits du « round » cliquables (1re mention, motif le plus long), fenêtre « Où c\'est ? » avec plan annoté et crédit', () => {
  const r = reperesValides(bank);
  assert.ok(r && r.etages['1'].startsWith('https://'), 'plans annotés de Banque');
  assert.equal(reperesValides({ ...bank, reperes: { etages: { '1': 'http://x' } } }), null, 'https seulement');
  assert.equal(reperesValides({ ...bank, reperes: undefined }), null);
  const lieux = [{ motif: 'Server', etage: 'ss' }, { motif: 'Server Stairs', etage: 'ss' }, { motif: 'CEO', etage: '1' }];
  const html = marquerLieux('Smoke tient Server Stairs <b>, Wamai dans Server. CEO puis CEO.', lieux);
  assert.match(html, /<button type="button" class="lieu" data-lieu="1">Server Stairs<\/button> &lt;b&gt;/);
  assert.match(html, /dans <button type="button" class="lieu" data-lieu="0">Server<\/button>\./);
  assert.equal((html.match(/data-lieu="2"/g) ?? []).length, 1, 'une seule fois par phrase');
  assert.equal(marquerLieux('Rien <ici>', []), 'Rien &lt;ici&gt;');
  assert.equal(marquerLieux('Serveur et CEOs', lieux), 'Serveur et CEOs', 'mots entiers seulement');
  const compos = renderCompos(bank, operators, { season, camp: 'def', site: 0, stack: 5 });
  assert.match(compos, /<strong class="conseil-label">Le round<\/strong><button type="button" class="ou-cest" data-etage="1">Où c'est \?<\/button>/);
  assert.match(compos, /class="lieu" data-lieu="\d+">CEO<\/button>/);
  const ceo = r.lieux.findIndex(l => l.motif === 'CEO');
  const f = renderReperes(bank, { lieu: ceo });
  assert.match(f, /<h2 class="reperes-titre" id="reperes-titre">CEO<\/h2>/);
  assert.match(f, /data-etage="1" aria-pressed="true">1er/);
  assert.match(f, /Sur le plan : <strong>CEO Office<\/strong>/);
  assert.match(f, /<img class="reperes-img" src="https:\/\/static\.wikia\.nocookie\.net\/[^"]+"/);
  assert.match(f, /Plan annoté : <a href="https:\/\/rainbowsix\.fandom\.com\/wiki\/Bank" target="_blank" rel="noopener">Ubisoft/);
  assert.match(renderReperes(bank, { etage: 'ss' }), /data-etage="ss" aria-pressed="true"/);
  assert.equal(renderReperes({ ...bank, reperes: undefined }), '');
});

test('repères sur nos plans : pièces r6maps, pièce citée en évidence, étage du site préféré, sensible à la casse', async () => {
  const pieces = await loadJson(dir + 'pieces.json');
  const chalet = real.find(m => m.slug === 'chalet');
  const r = reperesValides(chalet);
  assert.ok(r.pieces && r.lieux.some(l => l.motif === 'Wine' && l.label === 'Wine Cellar'));
  assert.equal(marquerLieux('en train de jouer', [{ motif: 'Train', label: 'Train Museum' }]), 'en train de jouer', 'casse respectée');
  for (const m of real.filter(x => x.reperes?.pieces)) {
    const p = pieces[m.slug];
    assert.ok(p && p.cadre.length === 4, m.slug + ' : cadre');
    for (const l of reperesValides(m).lieux) assert.ok(Object.values(p.etages).some(e => e.some(x => x[0] === l.label)), `${m.slug} : ${l.label} sur un plan`);
    for (const id of Object.keys(p.etages)) assert.ok(m.etages.some(e => e.id === id), `${m.slug} : étage ${id}`);
  }
  const wine = r.lieux.findIndex(l => l.motif === 'Wine');
  const f = renderReperes(chalet, { lieu: wine, pieces: pieces.chalet });
  assert.match(f, /data-etage="ss" aria-pressed="true"/, 'la cave est au sous-sol');
  assert.match(f, /<span class="piece piece-cible" style="left:[\d.]+%;top:[\d.]+%">Wine Cellar<\/span>/);
  assert.match(f, /<img class="reperes-plan-img" src="assets\/plans\/chalet-ss\.webp"/);
  assert.match(f, /Noms et positions des pièces : <a href="https:\/\/github\.com\/purechaose\/r6maps"/);
  const lib = r.lieux.findIndex(l => l.motif === 'Library');
  assert.match(renderReperes(chalet, { lieu: lib, etage: '1', pieces: pieces.chalet }), /data-etage="1" aria-pressed="true"/, 'étage du site si la pièce y est');
  assert.match(renderReperes(chalet, { lieu: wine, etage: '1', choix: true, pieces: pieces.chalet }), /n'est pas à cet étage/);
  assert.equal(renderReperes(chalet, { lieu: wine }), '', 'sans données de pièces : rien');
});
