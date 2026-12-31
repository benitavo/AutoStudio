# Origine des images du site

Mis à jour le 14/12/2026, après la correction de la perspective des rendus. Chaque image de voiture est soit une
photo de départ, soit un **vrai rendu VirtuAuto** de cette photo. Un rendu est fait avec le prompt
et le modèle du produit (`scripts/marketing/render.ts`, `gemini-nano-banana-2.1`) et n'est jamais
un montage présenté comme un rendu. Aucune image n'est achetée ni tirée d'une banque d'images.

## Outils (`scripts/marketing/`)

| Fichier | Rôle |
|---|---|
| `render.ts` | Appelle Gemini comme le produit : rendu sur un décor (`<voiture> <décor>`), scène générée (`--scene=`), retouche (`--retouch=`). Chaque appel est inscrit dans `gemini-ledger.json`, avec un arrêt net au plafond fixé par le propriétaire. |
| `decor_views.py` | Modélise les quatre décors et les photographie sous chaque angle de la prise guidée (`bpy`, sans GPU : environ une heure pour les 32 images ; `--export` écrit les fichiers du site). |
| `compare_assets.py` | Contrôle qu'un rendu n'a pas déplacé la voiture (alignement ORB sur la photo, refus au-delà de 1,5° de rotation). Écrit ensuite `public/compare/<voiture>/` et `public/renders/<voiture>/`. |
| `site_images.py` | Images de `public/features/generation.webp`, `public/styles/<décor>.jpg` (cartes du guide) et des guides illustrés par des rendus. |
| `guided_and_video_assets.ts` | Images des photos guidées (gabarits de l'éditeur) et vidéos d'exemple, dessinées par le code du produit : aucun appel Gemini. |
| `sources/<voiture>.webp` | Photos de départ des voitures d'exemple. |
| `exemples.ts`, `exemples_cars.ts` | Première version de la galerie « Neuf voitures, neuf vidéos » de l'accueil (29/12/2026, remplacée le 31/12/2026) : `vues` (lecture des vues par le lecteur du produit, corrigée à la main dans `sources/exemples/views.json`), `rendus` (un rendu par photo extérieure, par `render.ts`), `boites` (place de la voiture), `videos <langue\|all>` (moteur vidéo et voix du produit). `exemples_cars.ts` décrit les neuf voitures : décor, format, caméra, musique, voix et la phrase de chaque photo dans les six langues. |
| `demo/` | Démonstration « votre fond + votre logo » : showroom généré, logo fictif « Votre garage », pose du logo par le code de l'éditeur, test de bout en bout. |
| `gemini-ledger.json` | Registre des appels Gemini et de la dépense estimée (0,05 € l'image, estimation prudente). Il garde aussi les essais du 14/12/2026 sur la perspective (prompt seul, pièce re-photographiée, pièce décrite par écrit), abandonnés au profit des showrooms vus en biais. |

Les rendus bruts (`scripts/marketing/renders/`) ne sont pas versionnés.

## Images et origine

| Images | Origine |
|---|---|
| `public/background/*.jpg`, `thumb-*.webp` | Les quatre décors de l'éditeur (showroom lumière, studio noir, studio blanc, showroom du soir), générés par Gemini le 24/11/2026 (`render.ts --scene=fond-…`) : vides, sans marque ni texte. Les vignettes en sont des réductions. |
| `public/background/angles/<décor>/<angle>.jpg` | Les quatre décors vus des 7 angles des photos guidées et du profil droit (25/12/2026), envoyés au modèle selon le côté photographié. Pièces modélisées et rendues en 3D par `scripts/marketing/decor_views.py` (Blender), dans l'esprit des quatre décors : aucune image tierce, aucun appel Gemini ; vides, sans marque ni texte. Elles remplacent les deux showrooms vus en biais du 14/12/2026. |
| `scripts/marketing/sources/{coupe,suv,berline,sportive}.webp` | Photos « avant » générées le 23/11/2026 pour la démonstration : voitures génériques, sans logo ni plaque lisible. Leurs silhouettes rappellent des modèles réels. |
| `scripts/marketing/sources/citadine.webp` | Photo « avant » d'une citadine grise ordinaire sur un parc de bourg, générée le 13/12/2026 : sans logo ni plaque lisible (seule la bande bleue européenne porte une lettre, illisible à l'écran). |
| `scripts/marketing/sources/x-trail/*.jpg`, `boxes.json` | Vrais rendus VirtuAuto (28/12/2026, éditeur local, décor Studio noir, un essai payé) de cinq photos d'un Nissan X-Trail NISMO e-4ORCE prises dans un centre commercial au Japon, et la photo de sa console gardée telle quelle par « Garder pour la vidéo ». Photos de Tokumeigakarinoaoshima sur Wikimedia Commons, CC0 1.0 (domaine public, vérifié sur les pages des fichiers le 28/12/2026) : `File:Nissan_X-TRAIL_NISMO_Advanced_Package_e-4ORCE_(6AA-SNT33)_(N).jpg`, N = 7 (3/4 avant gauche), 8 (avant), 9 (profil droit), 10 (3/4 arrière droit), 11 (arrière), 14 (console). Plaques d'exposition « NISSAN », personne sur les rendus. La photo de la planche de bord (13) est écartée : volant à droite, affichette en japonais. `boxes.json` : la place de la voiture lue une fois par `car-box.server.ts`. |
| `scripts/marketing/sources/x-trail/photos/*.jpg` | Les cinq photos du X-Trail ci-dessus (même source Wikimedia Commons, CC0 1.0), copiées le 29/12/2026 avec le visage des passants et des personnes dans la voiture flouté une fois pour toutes : ce sont les « avant » des exemples. |
| `public/examples/x-trail/*.webp` | Exemples des articles et des guides dans les six langues (29/12/2026, `guided_and_video_assets.ts examples` et `formats <langue>`, sans appel payant) : `avant-apres-1` à `5` (photo floutée à gauche, vrai rendu Studio noir à droite), `serie-avant-apres` (les cinq), `serie-annonce` (cinq rendus et la console), `console.webp`, et `formats-<langue>.webp` (un même moment de la vidéo de présentation en vertical, carré et horizontal, phrase dans la langue). Chaque légende cite « Tokumeigakarinoaoshima, Wikimedia Commons, CC0 ». La plaque visible est la plaque d'exposition « NISSAN ». |
| `public/features/video/photos/*.webp` | Les photos de départ de la vidéo d'exemple, montrées à gauche de la vidéo dans la section `#video` (29/12/2026) : les cinq photos d'origine du Nissan X-Trail (mêmes fichiers Wikimedia Commons CC0 que ci-dessus, N = 7 à 11, visages des passants déjà floutés sur Commons) et la photo de la console (`6-console-centrale.jpg`, recadrée en 4:3), réduites à 480 × 360. |
| `scripts/marketing/sources/exemples/<voiture>/*.jpg`, `manifest.json`, `views.json` | Photos de départ des neuf voitures de la galerie vidéo, générées par le propriétaire avec Gemini et ChatGPT (dossier « batch 1 », 29/12/2026), réduites à 1600 px. Voitures inventées, sans marque ni plaque lisible ; les silhouettes rappellent des modèles réels mais ne portent aucun logo. `manifest.json` donne le fichier d'origine de chaque photo. Écartés : la voiture 5 (trois voitures différentes d'une photo à l'autre) et les intérieurs de la voiture 4 (`berline-noire`), qui viennent d'une autre voiture. Retouche : sur `hypercar-blanche/4.jpg` (arrière), un faux lettrage a été effacé (inpainting OpenCV). |
| `scripts/marketing/renders/exemple-<voiture>-<n>__<décor>__*.png` | Vrais rendus VirtuAuto de ces photos (29/12/2026, `render.ts`, prompt et modèle du produit, 38 rendus inscrits dans `gemini-ledger.json`, dont un refait : le profil du pick-up avait une planche sous la voiture). Gardés hors de git (`scripts/marketing/.gitignore`), comme les autres rendus. `fourgon-blanc` est rendu sur le fond d'un garage (`public/compare/custom/fond.webp`, comme « votre fond ») et porte le logo d'exemple posé par le code de l'éditeur. |
| `public/exemples/<voiture>-<vertical\|landscape>-<langue>.mp4`, `.webp` | Les vidéos de la galerie et leurs affiches, refaites le 31/12/2026 dans l'application elle-même (« Créer », montage plein écran), sans aucune retouche ensuite : mêmes photos de départ, fond remplacé par le produit au format de chaque film, décor visible aussi derrière les vitres, voix et musique du produit (sauf `hypercar-blanche`, musique seule). Phrases écrites à la main dans les six langues ; kilométrages et équipements d'exemple. Le fourgon est dans un showroom d'exemple où l'enseigne « Votre garage » est posée sur le mur. Réduites par `scripts/marketing/gallery_films.ts` (640 × 360 et 360 × 640). |
| `scripts/marketing/demo/logo-garage-<langue>.png` | Le logo d'exemple « Votre garage » (`logo-votre-garage.png`) redessiné avec les mots de chaque langue (`guided_and_video_assets.ts logos`, 28/12/2026), pour la carte de fin des vidéos d'exemple. |
| `public/compare/<voiture>/` | La photo « avant » et ses vrais rendus sur les quatre décors, cadrés sur la photo par `compare_assets.py`, en 2000, 1000 (`-sm`) et 720 px (`-md`, la taille d'un écran de téléphone) de large, plus une vignette de 240 px. **Showrooms refaits le 14/12/2026** avec le produit corrigé (pièce envoyée sous l'angle de la voiture, voiture garée parallèle ou perpendiculaire aux murs) : citadine, berline et coupé (soir), citadine et berline (lumière) au premier tirage ; sportive (lumière ; soir au second tirage) ; SUV (soir, au second tirage : le premier avait ajouté un écusson et effacé la plaque). Le SUV et le coupé n'ont plus de rendu showroom lumière : les nouveaux tirages tournaient la voiture de plus de 4° et ont été refusés, les anciens étaient de travers. Les rendus studio datent du 24/11/2026 (pas de mur, donc pas de défaut de perspective) ; le coupé n'a pas de studio noir. |
| `public/renders/<voiture>/` | Les mêmes rendus, entiers et non recadrés (sections « lot »). |
| `public/temoignages/*.webp` | Les cinq illustrations des témoignages de l'accueil (31/12/2026), en portrait 9:16, tirées des maquettes fournies par le propriétaire du site : deux posts Instagram (`sophie-post`, `hugo-post`), une conversation (`mehdi-conversation`), un écran de statistiques (`julien-statistiques`) et un SUV gris dans un showroom (`thomas-showroom`). La photo du post de Hugo est remplacée par le vrai rendu `public/renders/sportive/showroom-nuit.webp`, pour ne pas montrer deux fois le même SUV ; son icône « plusieurs photos » est redessinée. Noms, petits avatars, nom et logo du garage, chiffres et vignette des statistiques y sont floutés. Ce ne sont ni les voitures, ni les comptes, ni les résultats des clients cités : chaque carte les marque « Illustration ». Aucun visage à côté d'un prénom. |
| `public/compare/custom/*`, `public/features/votre-fond-logo.webp` | Démonstration « votre fond » (14/12/2026) : le showroom d'un concessionnaire photographié de biais (scène générée, voiture retirée par Gemini), puis le vrai rendu du coupé sur ce fond, envoyé tel quel comme le fait le produit ; logo fictif posé par `src/lib/logo-overlay.server.ts` (`demo/apply-logo.ts`). |
| `public/og/virtuauto.jpg` | Image des liens partagés (Open Graph, 1200 × 630, 30/12/2026) : le vrai rendu de la sportive en showroom du soir (`public/compare/sportive/showroom-nuit.webp`), recadré sans couper la voiture, avec le logo clair du site. Sert à toute page publique sans image à elle (`socialMeta`, `src/lib/seo.ts`). |
| `public/features/generation.webp` | Moitié photo et moitié rendu du coupé en showroom du soir (`site_images.py`, 14/12/2026). |
| `public/features/retouche.webp` | Vraie retouche (14/12/2026) du nouveau rendu de la citadine en showroom lumière, avec la consigne « Rends la lumière plus chaude et plus douce, comme en fin de journée ». À gauche le rendu, à droite la retouche. |
| `public/features/photo-guidee.webp`, `public/guides/images/photos-guidees-*.webp` | La photo « avant » de la citadine, recadrée comme le demande le guidage, seule ou sous le gabarit du 3/4 avant gauche ; les 7 gabarits d'intérieur sur fond encre (28/12/2026). Ce ne sont pas des captures de l'application, et l'accueil le dit. |
| `public/features/video/presentation-<langue>.*`, `public/blog/images/video-presentation-<langue>.webp` | Vraies vidéos de présentation, refaites le 28/12/2026 par le moteur du reportage (`guided_and_video_assets.ts video <langue>`) : le reportage du Nissan X-Trail ci-dessous, cinq rendus et la console, avec la voix du produit (un appel Gemini par langue ; l'allemande, faite sans clé avec `video de voix-anglaise`, reprend le son de l'anglaise sous des phrases en allemand, et ses légendes le disent) et la musique, et le logo d'exemple sur la carte de fin. Les phrases françaises sont celles que le produit a écrites pour cette voiture le 28/12/2026, traduites à la main pour les autres langues ; le kilométrage (18 500 km, 11 500 miles en anglais) et les points forts sont des exemples tapés comme le ferait un vendeur, la légende le dit. Trois de leurs images pour l'article. |
| `public/features/video/recap-<langue>.*` | Vidéos récapitulatives de l'accueil, une par langue (30/12/2026, environ 48 s, 720 × 1280, 2,5 à 2,9 Mo) : écrans de l'application dans la langue, des photos guidées à la vidéo avec voix, réduits des `recap-<langue>.mp4` et `virtuauto-recap.mp4` des fichiers du projet (1080 × 1920). Voitures et garage d'exemple ; la voix est celle de la vidéo d'exemple du X-Trail, la musique celle du produit. L'allemande finit sur la citadine rouge de la galerie : le film allemand du X-Trail a une voix anglaise. |
| `public/features/{photo-guidee,generation,votre-fond-logo}-800.webp` | Les mêmes images que ci-dessus, réduites à 800 px (`sharp`, qualité 80, 30/12/2026) pour les petites cartes des étapes de l'accueil. |
| `public/features/etape-video.webp` | Étape « La vidéo de vente » de l'accueil (30/12/2026) : une image de la vidéo d'exemple `muscle-jaune-landscape-fr.mp4`, recadrée sur la voiture, sans texte. |
| `public/styles/<décor>.jpg` | Rendus entiers réduits, pour les cartes de décor du guide utilisateur (showrooms : berline en lumière, coupé le soir, refaits le 14/12/2026). |
| `public/guides/images/*` | 12 images faites de rendus actuels (`site_images.py`, les 7 qui montrent un showroom refaites le 14/12/2026). Depuis le 13/12/2026, 4 photos de départ d'exemple (`meilleur-angle`, `nettoyage`, `photo-interieur`, `smartphone`) remplacent d'anciennes photos clients, dont la licence n'était pas confirmée et où l'on lisait des enseignes. |
| `public/blog/video/*` | Images des articles sur la vidéo (28/12/2026), écrites par `scripts/marketing/video_article_assets.ts` sans aucun appel à un modèle : images de vraies vidéos du produit, une par langue (leur texte est dans l'image), celle du Nissan X-Trail et cinq faites d'un seul rendu ; avant/après, formats et décors composés à partir de `public/compare` et `public/renders`. Voitures sans marque et caractéristiques d'exemple, les légendes le disent. |
| `public/blog/images/*` | Recomposées le 13/12/2026 puis le 14/12/2026 sur les nouveaux rendus (1200 × 630) à partir de `public/compare` et `public/renders` : une photo, un rendu, ou une moitié photo et une moitié rendu de part et d'autre d'un filet ambre. Elles remplacent les images d'octobre faites sur les anciens fonds. |

La maquette de téléphone de la section « vidéo » est dessinée en CSS autour d'un vrai rendu
(`Features.tsx`) : ce n'est pas une capture de l'application.

## Musique

`src/lib/presentation-video/musique.m4a` (26/12/2026, allongée à 39 s le 28/12/2026 pour les reportages de 35 s) : musique des vidéos de présentation, morceau original
écrit et synthétisé note à note par `scripts/marketing/video_music.py`, sans échantillon, banque de sons ni IA.
Les clients peuvent la publier partout sans droits à payer.

## Retirés le 13/12/2026

Retirés parce que plus aucune page ne s'en servait :

- les images de l'ancienne scène 3D (`public/site-3d/`) ;
- les anciennes voitures clients (`public/showcase/voitures/`) et les vidéos de démonstration ;
- les photos détourées des pages de connexion (`scroll-car-*`) ;
- les anciens fonds de cartes (`styles/garage-neon`, `hangar-industriel`, `parking-souterrain`,
  `piece-vide`) ;
- les captures `howitworks-*`, `marketing/*` et `features/kit-marketing.webp` ;
- l'ancien logo PNG.

Le logo (`src/components/Logo.tsx`) est le symbole « avant/après » (voiture mi-grise, mi-blanche dans un viseur ambre, 31/12/2026) suivi du nom « VirtuAuto. » en SVG. Le symbole a été fourni par le propriétaire (« Vorher-Nachher-App-Icon ») et découpé dans une capture d'écran à 735 px : `public/logo-virtuauto-icone.png` (icône entière), `public/logo-virtuauto-symbole.png` (recadré, coins arrondis, pour le logo et les e-mails), `src/app/icon.png`, `apple-icon.png` et `favicon.ico` (icône de l'onglet). Avec le fichier d'origine en plus grand, refaire ces cinq images. L'histoire de la scène 3D se
trouve dans `docs/archive/`.

## Polices

Archivo (Google Fonts, Omnibus-Type), SIL Open Font License 1.1, chargée par `next/font`.
