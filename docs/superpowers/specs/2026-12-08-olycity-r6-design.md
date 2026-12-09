# OLYCITY R6 — design

Date : 8 décembre 2026 · saison Y11S4 « Operation Vital Signal » (sortie le 1er décembre 2026).

## Intention

Un site de référence en français pour le groupe OLYCITY qui joue Rainbow Six Siege en classé.
Quelqu'un ouvre une map et sait **quoi jouer et quand** : quels agents prendre et bannir,
quel côté est fort, quelle compo monter en attaque et en défense, et quelles strats regarder.

Pourquoi maintenant : la nouvelle saison change beaucoup de choses (Doc refait, MBZ-19,
Thunderbird renforcée, fusils à pompe affaiblis, Banque modifiée, classé coupé en Solo/Duo et Flex).

## Objectifs

- Une page par map du pool classé : côté favorisé, bombsites, bans conseillés, compo d'attaque,
  compo de défense, points d'attention de la saison.
- Une page saison : ce qui change dans Y11S4 et ce que ça implique pour nos choix.
- Des données **sourcées et datées** : chaque chiffre dit d'où il vient et de quelle période.
- Un site toujours en ligne, qui ne dépend pas du mini-PC.

## Hors sujet

- Suivre les parties ou les stats de chaque joueur (pas d'API Ubisoft publique fiable).
- Comptes, votes, commentaires.
- Héberger des vidéos (c'est le rôle de strats.olycity.fr).

## À éviter absolument

- Inventer des statistiques : aucune donnée classée **par map** n'est publique. Ce qui est
  déduit est marqué comme choix OLYCITY, ce qui est mesuré porte sa source.
- Présenter comme actuelles des données d'une saison passée sans le dire.

## Sources (recherche du 8 décembre)

Chaque source a un poids différent ; le site affiche toujours laquelle il cite.

- **Officiel Ubisoft** (référence) : page de saison Vital Signal (équilibrage chiffré), dev blog
  Ranked Solo/Duo et Flex, Designer's Notes Y11S3 mi-saison (bans classé PC Platine+, Y11S3.1 :
  Solid Snake 58 %, Ace 44 %, Ram 22 %, Thermite 16 %, Dokkaebi 12 % ; Mira 89 %, Kaid 50 %,
  Azami 18 %, Bandit 9 %, Thorn 7 %). Ubisoft n'a pas encore publié de chiffres Y11S4.
- **R6S Gemi Tactics** (Corée, Team GEMI, créateur officiel Ubisoft) : tier list Y11S4 séparée
  Solo/Duo et Flex, guide par map avec équilibre attaque/défense (ex. Banque 48 / 52 %) et
  agents conseillés par bombsite. Point de vue asiatique, souvent différent du nôtre (Ace et Mira
  en B) : utile pour recouper.
- **siege.gg** (pro) : taux de victoire de la défense par map et par bombsite.
- **pickorban** (tier list « avis de la rédaction », reprise de Y11S3), **timesaver.gg**
  (bans Y11S3.3), **esportstales** (bans Y11S1, ancien) : à recouper, jamais seuls.
- **Presse japonaise** (4Gamer, Game Watch) : confirme les changements de saison.
- Pas lisibles par Claude : Reddit, Liquipedia et SteamDB (vérification anti-robot, qu'on
  respecte), r6.tracker, le wiki japonais atwiki (refus 403).

**Pool classé Y11S4 — 15 maps**, identique dans r6prep (vérifié en jeu le 5 décembre),
siegestrats, timesaver et R6S Gemi : Banque, Frontière, Casino Calypso, Chalet, Club House,
Littoral, Consulat, Forteresse, Kafe Dostoïevski, Kanal, Repaire, Nighthaven Labs, Oregon,
Outback, Villa. Dont les **9 maps pros** : Banque, Frontière, Chalet, Club House, Villa,
Forteresse, Kafe, Repaire, Nighthaven Labs. Hors classé : Emerald Plains, Gratte-ciel, Parc
d'attractions.

## Approches envisagées

1. **Site fixe séparé (choisi)** — HTML/CSS/JS sans build, hébergé gratuitement sur GitHub
   Pages, toujours en ligne. Liens vers strats.olycity.fr. Ne voit pas encore le contenu des TikToks.
2. Ajouter la méta dans strats.olycity.fr — tout au même endroit mais tombe avec le mini-PC,
   code de Liam.
3. Site fixe + export léger des strats validées — prévu **plus tard**, quand Liam a de nouveau
   internet ; les compos pourront alors citer les TikToks du groupe.

## Ce qui est décidé

- Français, look OLYCITY (fond sombre, polices Tomorrow et DM Sans), lisible sur téléphone.
- Pages : Accueil (saison + méta générale) · Maps (grille du pool) · une page par map · Agents
  (changements de la saison et tendances).
- Données dans des fichiers JSON séparés du code, mis à jour à chaque patch, chaque entrée avec
  `source`, `url` et `periode`.
- Compo = 5 agents avec leur rôle (ouverture/hard breach, soutien, entrée, info, flex), une
  alternative par poste quand l'agent est banni, et le bombsite visé.

## Direction visuelle : OLYCITY × R6

L'idée : **le plan de la map devient la page.** Comme le plan tactique qu'on regarde avant un
round, chaque page de map est une coupe du bâtiment, étage par étage, avec les bombsites posés
dessus ; la compo se lit comme l'écran de choix des agents.

- **Couleurs** : celles d'OLYCITY, **rouge et noir** (noir #0c0d11, rouge OLYCITY #ff4656
  réservé aux actions et à ce qui est conseillé, blanc cassé pour le texte). Le jaune n'est pas
  utilisé : c'est la couleur du mode League of Legends. Les deux couleurs de camp de R6 portent
  le sens, jamais la déco : **orange attaque** et **bleu défense** (assez éloignés du rouge pour
  ne pas se confondre).
- **Images** : visuels officiels publiés par Ubisoft sur son site (agents, maps), crédités ; et
  les **plans officiels (blueprints)** qu'Ubisoft met en téléchargement pour chaque map, posés en
  fond façon plan d'architecte, avec nos bombsites et annotations par-dessus. Les fichiers du jeu
  (`.forge`) ne sont pas utilisés. Le plan de Banque date de juillet 2026 : il ne montre pas encore
  l'entrée Alley Access de Y11S4, signalée par une annotation.
- **Typo** : Tomorrow (titres, chiffres) et DM Sans (texte), déjà celles d'OLYCITY ; Tomorrow a
  le côté carré et technique de l'interface de Siege.
- **Formes** : angles nets (rayon 2–4 px), traits fins de plan d'architecte pour les étages,
  aucun dégradé décoratif. Les chiffres en chasse fixe, alignés.
- **Écran de map** (téléphone et ordinateur) :

```
BANQUE                                   ATK 48 · DEF 52   ← équilibre (source)
Bans conseillés   [ATK ✕ Thatcher] [DEF ✕ Mira]
─────────────────────────────────────────────────────────
 2F  ▸ Bureau du PDG / Salon de direction   DEF gagne 5x % (siege.gg)
 1F  ▸ Salle du personnel / Guichets
 SS  ▸ Casiers / Vidéosurveillance          ← étages empilés comme une coupe
─────────────────────────────────────────────────────────
DÉFENSE · 2F    [Mute][Kaid][Azami][Valk][Smoke]   alt. si banni : Bandit…
ATTAQUE · 2F    [Thermite][Thatcher][Ace][Dokka][Iana]
Strats du groupe → strats.olycity.fr (Banque · 2F)
```

## Laissé au constructeur

- Mise en page détaillée, en suivant le skill web-design.
- Formulation des conseils par map, à partir des sources et marquée « choix OLYCITY ».

## Questions ouvertes

- Hébergement : dépôt GitHub sous ton compte Skybreacoeur (comme TrollPicks+), puis
  `r6.olycity.fr` quand le DNS d'olycity.fr le permet.
- Petit récap des rangs : plus tard, rempli à la main (Solo/Duo et Flex), pas automatique.
