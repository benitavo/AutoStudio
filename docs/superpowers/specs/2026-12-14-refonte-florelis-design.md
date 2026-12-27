# Refonte façon Florelis et perspective des rendus

**Date** : 14/12/2026 | **Branche** : `refonte/florelis` | **Validé par** : le client, le 14/12/2026

## Pourquoi

Le site refait le 13/12 est plus clair, mais il « fait générique ». Le client veut la mise en
forme de son autre produit, Florelis (florelis-app.com), avec le contenu actuel de VirtuAuto. Sur
les photos d'exemple, la voiture ne suit pas la pièce : salle vue de face, voiture de trois
quarts, murs et vitres en biais par rapport à elle. Ces photos sont de vrais rendus du produit :
le défaut est celui de l'application, que les clients ont aussi.

## Objectifs

1. **Perspective juste dans le produit** : la pièce est re-photographiée depuis la position de
   l'appareil de la photo d'origine ; la voiture est droite dans la pièce, sa longueur parallèle
   ou perpendiculaire à un mur principal ou à la vitrine, roues à plat sur le sol, même ligne
   d'horizon que la photo.
2. **Tous les rendus du site refaits** avec la consigne corrigée, chacun contrôlé.
3. **Site public et pages de connexion refaits** sur le modèle Florelis « Croquis », aux couleurs
   de VirtuAuto.

## Hors champ

- La mise en page de l'application connectée (tableau de bord, éditeur, bibliothèque,
  facturation) : elle ne change pas, seules ses couleurs suivent les nouveaux jetons.
- Les routes `src/app/api/*`, `credits.ts`, `fulfillment.ts`, le schéma Prisma.
- Les éditions en anglais de Florelis, son tableau de palette végétale, ses exemples de jardins.

## À ne surtout pas faire

- Inventer un avis, un témoignage, un « mot du fondateur », un logo client ou un chiffre. Pas de
  section témoignages tant qu'il n'y a pas d'avis approuvé ; pas de mot du fondateur sans texte
  fourni par le client.
- Choisir à la main les rendus réussis sans corriger la consigne : le site montrerait mieux que
  ce que le produit fait.
- Recopier Florelis mot pour mot ou garder son vert : le site reste VirtuAuto.
- Dépasser le budget Gemini : 2,00 € accordés, arrêt net à 1,90 € (`render.ts`).

## Contraintes

Celles de CLAUDE.md et de la constitution (`.specify/memory/constitution.md`) : base locale
seulement, aucun secret affiché, commentaires de code en anglais, textes et commits en
français, typographie française. Accessibilité : un `h1` par page, focus visible, cibles de
44 px, contrastes AA, `prefers-reduced-motion`. Pas de débordement à 390 px.

## Approches

### Perspective

| Approche | Coût par rendu | Effet | Choix |
|---|---|---|---|
| A. Corriger la consigne du rendu (`buildBackgroundSwapPrompt`) | inchangé (1 appel) | Corrige le produit et le site d'un coup | **Retenue** |
| B. Deux passes : la pièce vide re-projetée selon la photo, puis le rendu | double, plus lent | Plus sûr si le modèle ignore la consigne | Repli si A échoue aux essais |
| C. Retenter les rendus du site jusqu'à en avoir de bons | variable | Ne corrige rien pour les clients | Écartée (malhonnête) |

La consigne actuelle se contredit : « garder l'angle de IMAGE 1 » et « reprendre exactement la
scène de IMAGE 2 et sa perspective ». La nouvelle dit : IMAGE 2 montre le **lieu**, pas le
cadrage ; reconstruire ce lieu vu depuis l'appareil de IMAGE 1 (hauteur, focale, horizon) ;
choisir où passent les murs pour que la voiture soit garée droite (parallèle ou à 90° d'un mur
principal ou de la vitrine) ; lignes du sol et des murs fuyant vers les mêmes points que les
lignes de la voiture (bas de caisse, toit pour la longueur ; pare-chocs, phares pour la
largeur) ; roues posées sur le sol, ombre de contact sous chaque roue. Le reste de la consigne
(voiture intacte, pas de texte inventé) est gardé.

**Essais d'abord** : 3 voitures (citadine, sportive, coupé) sur les décors où le défaut se voit
le plus (showroom du soir, showroom lumière, fond du client), comparés aux rendus actuels. Si la
consigne A ne suffit pas, on passe à B avant de refaire quoi que ce soit.

### Mise en forme

| Approche | Choix |
|---|---|
| Porter les composants de Florelis (`Verdia`, origin/main du 06/12) en les adaptant : `HandArrow`, `Annotated`, `HeroPhotoDrop`, police manuscrite, Archivo étroite auto-hébergée | **Retenue** : le client veut ce rendu-là, le code existe et a déjà été audité (mobile, CLS) |
| Refaire à partir des captures d'écran | Écartée : plus long, moins fidèle |

## Ce qui est décidé

**Couleurs** (jetons `as-*` dans Tailwind, mêmes rôles que `fl-*` de Florelis) : encre graphite
`#15171A` (bandeau d'accueil, texte, pied de page), papier crème `#F2EFE6` (fond des pages),
surface blanche, filets `#DEDAD0`, texte secondaire graphite adouci, action ambre du logo
(bouton ambre, texte encre, contraste AA), accent clair sur fond sombre en sable ambré.

**Typographie** : titres en Archivo à 75 % de largeur (fichier `archivo-75-latin.woff2` de
Florelis, licence OFL, 36 Ko, police de repli Arial rétrécie), texte en Inter, notes et
légendes en Architects Daughter (jamais pour un paragraphe ni un bouton).

**Accueil**, dans l'ordre de Florelis :
1. Bandeau sombre : titre, sous-titre, phrase d'accroche ; comparateur avant/après glissable ;
   légende manuscrite ; zone « Déposez la photo d'une voiture » ; preuve sous la zone (rendus
   offerts lus dans `PricingConfig`, sans carte bancaire, crédit rendu si le rendu échoue) ;
   lien « Ou commencer sans photo ».
2. « Trois temps » : photo du parc, choix du décor (encadré « ce que VirtuAuto vérifie »),
   photo d'annonce ; flèches au stylo entre les étapes ; note manuscrite sur le refus d'une
   photo sans voiture (sans débit).
3. Rendu annoté : pastilles numérotées sur un rendu (sol recréé et reflet, ombre de contact,
   carrosserie et jantes d'origine, plaque d'origine), bouton « Voir la photo d'origine », puis
   le tableau « Ce qui change, ce qui ne bouge pas ». Chaque pastille nomme ce qui se voit
   vraiment sur l'image.
4. Retouche ciblée : la vraie retouche, zone entourée en pointillé, note manuscrite.
5. « D'autres voitures, rendues telles quelles » : deux comparateurs, légendes manuscrites
   (voiture, décor).
6. Votre fond et votre logo, puis le lot de cinq photos (contenu actuel, nouvelle forme).
7. Tarifs (cartes Florelis, prix de `PricingConfig`, « Notre conseil »), FAQ sur deux colonnes,
   « Pour aller plus loin » (trois guides), dernier appel sur une grande photo de showroom.

**Zone de dépôt** : la photo attend dans le navigateur (IndexedDB) pendant l'inscription ;
l'éditeur l'ouvre au premier passage, prête à être rendue. Connecté, la zone mène directement
à l'éditeur. Mêmes formats et limite de taille que l'éditeur.

**Autres pages publiques** (tarifs, fonctionnalités, guides, blog, aide, à propos, contact,
démo, nouveautés, légal, désinscription) et **connexion, inscription** : même en-tête crème,
même pied de page sombre à colonnes, titres condensés, filets entre sections, légendes
manuscrites là où Florelis en met.

**Images** : rendus refaits pour les 5 voitures sur leurs décors, la démonstration « votre
fond », la retouche, les images composées du blog et des guides qui en dépendent. Chaque rendu
est contrôlé au zoom : voiture inchangée (`compare_assets.py`), alignement avec les murs et le
sol, aucun logo ajouté. Un rendu raté est refait ou écarté, et `ASSETS.md` le dit.

## Laissé au constructeur

Le découpage exact des composants, les textes de détail (dans le ton actuel, sans affirmation
invérifiable), le choix du rendu annoté et des deux exemples, la photo du dernier appel.

## Vérification

`tsc`, lint, build, `check:*`, pytest, `npm run test:e2e` (avec `E2E_RENDER=1` une fois),
Lighthouse mobile de l'accueil, captures 1440 et 390 px relues ; un test Playwright de la zone de
dépôt (photo déposée, inscription, photo présente dans l'éditeur).
