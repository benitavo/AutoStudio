# VirtuAuto

SaaS de photos de véhicules par IA pour concessionnaires : la photo d'une voiture du stock reçoit
l'un des 4 décors de référence (studio, showroom…) sans que le véhicule change, puis retouches et
vidéos pour les réseaux. Site en français (`/`) et en anglais, espagnol, portugais, italien, allemand
(accueil, tarifs, connexion, application), éditeur basé au Portugal (pages légales). Dépôt :
`benitavo/AutoStudio` ; sa branche `main` est déployée sur Vercel. Même socle technique que Florelis
(`benitavo/Verdia`, rendus de jardins), dont les correctifs génériques ont été repris le 21/11/2026
(branche `feat/socle-florelis`).

Appelé AutoStudio jusqu'au 27/12/2026. L'ancien nom ne reste que là où le changer casserait quelque
chose : dépôt GitHub, ancienne adresse de contact à ignorer (`site-config.ts`),
`PURPOSE` de `unsubscribe.ts` (liens déjà envoyés), application et secret Modal, bases IndexedDB des
brouillons, base locale ; `BrandStorageMigration` reprend ce que les navigateurs gardaient sous
l'ancien nom. Domaine du site : `www.myvirtuauto.com` (réglé sur Vercel) ; `www.autostudio-app.com`
y redirige.

## Règles absolues

- **Base de données** : le CLI Prisma et `prisma/seed.ts` lisent `.env`, qui vise la base
  partagée (Prisma Postgres). Ne jamais lancer `npx prisma migrate dev|reset`, `db push` ni
  `db seed` directement. En local : `npx tsx scripts/local-db.ts migrate|new <nom>|seed <email>
  <mdp>`, qui refuse toute URL non locale. La production se migre à chaque déploiement de
  production (`vercel-build` lance `scripts/migrate-production.ts`, docs/mise-en-ligne.md) : une
  migration poussée sur `main` part en production.
- Le dev local appelle la **vraie clé Gemini** : chaque rendu coûte (~0,05 € l'image). Demander un
  budget en euros avant une série de rendus de test.
- Pas de commit, push, déploiement ni écriture en base partagée sans demande explicite.

## Stack (package.json)

- Next.js `^15.5.31` (App Router, Turbopack en dev), React `^19.1.0`, TypeScript `^5.7.3`
- Prisma `^7.8.0` avec `@prisma/adapter-pg` + `pg` (pool borné, `src/lib/db.ts`) ; client généré
  dans `src/generated/prisma` (import `@/generated/prisma/client`) ; migrations dans
  `prisma/migrations`
- NextAuth `5.0.0-beta.32` + `@auth/prisma-adapter`, bcryptjs ; next-intl `^4`
- Stripe `^17.5.0`, Resend `^4.8.0`, `@vercel/blob`, `@vercel/functions` 3.10.4, client-zip 2.5.1
- posthog-js / posthog-node, sharp ; Gemini en REST direct (`fetch`, pas de SDK) ; service GPU
  Python sur Modal (`services/vehicle-protection`)

## Commandes

| Commande | Rôle |
|---|---|
| `node C:\Users\BenoitRibeaud\.florelis-dev-db\start.mjs` | Postgres 17 local (port 54329, base `autostudio`) |
| `npm run dev` | `next dev --turbopack` ; `.env.local` surcharge `DATABASE_URL`, vide `RESEND_API_KEY` (emails journalisés) |
| `npm run build`, `npm run lint`, `npx tsc --noEmit` | build, lint, types |
| `npm run check:watchdog`, `npm run check:vehicle-protection`, `npm run check:photo-check` | tests hors ligne (`node:assert`, sans réseau ni base) |
| `npm run check:fulfillment` | attribution des plans et crédits sur la base locale (refuse toute autre), idempotence |
| `npm run check:stripe-webhook` | événements Stripe signés passés à la vraie route, base locale, sans appel à Stripe : ceux de Florelis (même compte Stripe) répondent 200 sans rien changer |
| `npm run check:safe-callback` | retour après connexion (`callbackUrl`) limité au site : tabulations, antislash, segments « . » refusés |
| `npm run check:prompts`, `npm run check:backgrounds` | consigne de rendu (voiture droite dans la pièce, cadre imposé) ; un fond par angle pour chaque décor, choisi selon le côté photographié ; logo du client entier, à l'endroit et visible sur chaque mur |
| `npm run check:translations`, `npm run check:yearly-plans` | chaque `tr('…')` traduit dans les cinq langues (en allemand seulement pour un texte des seules pages de `GERMAN_PATHS`) ; formules annuelles et Mini (prix, crédits, clés de période) |
| `npm run check:car-kept` | couleur de la voiture tenue à celle de la photo, photo d'origine reposée sur sa version agrandie, logo débarrassé de son carré blanc (hors ligne) |
| `npm run check:photo-file` | photo acceptée par l'accueil et l'éditeur (HEIC reconnu à l'extension, 20 Mo au plus) ; photo déposée gardée 24 h et lue une fois |
| `npm run check:render-request` | rendu retrouvé après une coupure de connexion, jamais demandé ni payé deux fois |
| `npm run check:guided-shots` | photos guidées : 7 angles, 7 vues d'intérieur, avis de hauteur selon l'inclinaison du téléphone, cadre 4:3 |
| `npm run check:presentation-video` | vidéo de présentation : 20 à 35 s, une phrase par image dans l'ordre d'un essai (images absentes sautées, une seule image, sans texte), champs du vendeur nettoyés et jamais pris pour une consigne, image changée sur les fins de phrase mesurées dans la voix (pièges : respirations, chiffres), deux lignes au plus sans ponctuation en début de ligne, texte jamais sur la voiture ni sous les boutons des réseaux, voiture entière dans le cadre, listes de véhicules, puis une vraie vidéo par format, avec et sans musique (ffmpeg, sans réseau) |
| `npm run check:signature-video` | montage plein écran : réglages reçus nettoyés, voiture entière et jamais sous les mots quel que soit le format, champ vide absent de la fiche, puis un vrai film par format, dont un en décor clair (ffmpeg, sans réseau, environ 45 s) |
| `npm run check:vehicle-catalog` | liste des voitures vendues depuis 1990 : format, doublons, une voiture témoin par marché, toute année possible |
| `npm run check:vehicle-search` | recherche de voiture en un champ (année ou nom de modèle, accents), voitures ajoutées par le garage sans doublon |
| `npm run check:vehicles` | « Mon parc » : champs de la fiche, prix barré, textes tirés de la fiche, chiffres inventés refusés, corrections gratuites d'une vidéo |
| `npm run test:e2e` | Playwright sur Chrome installé, contre `npm run dev` : chaque page publique à 1440 et 390 px, puis le parcours client complet et la photo déposée sur l'accueil jusqu'à l'éditeur, sur la base locale. `E2E_RENDER=1` ajoute un vrai rendu et un refus (~0,06 €) |
| `npx playwright test --project=langues` | « Créer » dans les six langues, à 360 et 1440 px : chaque liste et chaque choix, texte coupé refusé ; un vrai film par langue avec une voix factice (aucun appel payant), contre `npm run dev` |
| `python -m pytest services/vehicle-protection/tests -q` | composition du service GPU, sans GPU |
| `npx tsx scripts/check-production.ts https://<domaine>` | état de la production vu de l'extérieur (lecture seule) |

## Architecture

- Pas de `src/app/layout.tsx` : quatre mises en page racines (`[locale]`, `(auth)`, `app`, `v`) dessinées par
  `src/components/RootDocument.tsx`. Les pages publiques sont construites d'avance (31/12/2026) : chaque page et
  mise en page de `(marketing)` appelle `setRequestLocale`, et rien n'y lit `headers()` ni `cookies()`, sinon tout
  le site redevient lent (`private, no-store`). Elles n'embarquent que leurs textes : `src/i18n/public-texts.json`,
  écrit par `npm run check:translations -- --write`.
- `scripts/patch-react.mjs` (`postinstall`) corrige l'erreur React #418 dans le React embarqué par Next 15.5 ; à
  retirer au passage à Next 16.
- Fenêtres de dialogue : `src/lib/use-dialog.ts` (focus, Échap). Langue d'un client pour ses e-mails : `User.locale`.
- `src/app/[locale]/(marketing)/` : site public, blog, guides, guide, tarifs, pages légales,
  `/unsubscribe`. Accueil et tarifs aussi sous `/en`, `/es`, `/pt`, `/it`, `/de` (allemand
  depuis le 28/12/2026), comme le blog et les guides. L'allemand a aussi tout le reste du site
  public (`GERMAN_PATHS` : fonctionnalités, à propos, contact, aide, démo, nouveautés, guide
  utilisateur `content/guide/de/`, pages légales, désinscription) ; contact et pages légales ont
  leur texte à part (`contact/copy.ts`, `legal/_de/`, à tenir à jour avec le français), les autres
  passent par `tr()` (`messages/ui/de.json`). Pour les autres langues, ces pages n'existent qu'en
  français et y redirigent (`middleware.ts`, `TRANSLATED_PATHS` dans `src/i18n/routing-config.ts`). Hors du français, l'en-tête et le pied de page taisent les liens
  vers les pages françaises, l'accueil les guides et les avis.
  Accueil en showroom sombre depuis le 30/12/2026 (DESIGN.md), en-tête compris ; le reste du site est
  sur papier crème. `Journey` : une vidéo, puis le chemin des étapes : la récapitulative,
  une par langue (`public/features/video/recap-<langue>.mp4` et `.webp`). Accueil voulu court.
  Le détail (photos guidées, retouche, fond et logo, lot, vidéo) est sur les fonctionnalités : sections
  (`GuidedPhotos`, `PresentationVideo` ; gabarits de l'éditeur, vidéos d'exemple par langue écrites par
  `scripts/marketing/guided_and_video_assets.ts`).
  Accueil en sections dans `_home/` ; en-tête, pied de page, comparateur avant/après, tarifs,
  FAQ partagés dans `src/components/site/` ; notes en italique, flèches et zone de
  dépôt de photo dans `src/components/croquis/` (charte « Croquis » reprise de Florelis le
  14/12/2026). Logo : symbole avant/après (31/12/2026, aussi l'icône de l'onglet, `src/app/icon.png`) suivi du nom « VirtuAuto. » en SVG (`src/components/Logo.tsx`, origine dans ASSETS.md). Règles
  visuelles : DESIGN.md ; origine des images : ASSETS.md (jamais d'avis, de logo client ni de
  chiffre inventé).
- `scripts/marketing/` : images du site (`render.ts` avec registre et plafond de dépense Gemini,
  `compare_assets.py` pour les comparateurs, `site_images.py` ; Python avec Pillow, NumPy, OpenCV).
- `src/app/(auth)/`, `src/auth.ts`, `src/auth.config.ts`, `src/lib/auth-url-guard.ts`.
- `src/app/app/` : application connectée. `editor/EditorClient.tsx` (une requête par photo),
  `library` (zip groupé), `billing` (filet de paiement, annulation), `brand-kit`, `admin/*`.
- `src/app/api/` : `background-swap` (rendu), `retouch`, `photos/[id]/marketing-*`,
  `billing/{checkout,fulfill,cancel,portal,history}`, `webhooks/stripe`, `cron/*`, `health`,
  `unsubscribe`, `admin/*`.
- `src/lib/` : `.server.ts` = serveur uniquement.
  - `gemini.ts` : `IMAGE_MODEL` (`gemini-nano-banana-2.1`), limites de temps, erreurs
    (`GeminiBlockedError`, `GeminiUnavailableError`), une relance, cadre de la photo imposé.
  - `carPrompts.ts`, `carBackgrounds.ts`, `carStyles.ts` : prompts et décors.
  - `photo-file.ts` (photo acceptée, partagé par l'accueil et l'éditeur), `pending-upload.ts`
    (photo déposée sur l'accueil, gardée dans IndexedDB jusqu'à l'éditeur).
  - `guided-shots.ts` : photos guidées de l'éditeur (`src/components/app/GuidedShoot.tsx`), 7 de
    l'extérieur puis 7 de l'intérieur, chaque partie au choix. Une photo d'intérieur se reconnaît à
    son nom (`isInteriorFileName`, `car-view.ts`). Cinq des sept montrent l'extérieur (`outside`) :
    le décor y remplace ce qu'on voit par les vitres ou la portière ouverte, un crédit chacune, seulement si le
    client coche la case ; les autres restent telles quelles, sans crédit, jointes au
    téléchargement ; elles n'existent que dans la page. Extérieur : la
    hauteur se déduit de l'inclinaison du téléphone (aucun capteur ne la donne) ; sans caméra dans
    la page, l'application photo du téléphone prend le relais. Gabarits écrits par
    `scripts/marketing/shoot_outlines.py`. `Permissions-Policy` doit garder `camera=(self)`.
  - `presentation-video/` : vidéo de présentation (`/app/video`, `POST /api/presentation-video`), un
    reportage de 20 à 35 s sur 1 à 10 images d'une même voiture : l'extérieur dans un seul décor
    (vérifié par la route), l'intérieur tel que photographié. Une image, une phrase, dite pendant
    que l'image est à l'écran. `scenario.ts` range les vues dans l'ordre d'un essai (3/4 avant, face,
    profil, 3/4 arrière, cockpit, compteur, console, places arrière, coffre, autre 3/4 avant) et donne
    son sujet à chaque image ; `vehicle-text.server.ts` écrit une phrase par image (Gemini, d'après la
    marque, le modèle et l'année de `vehicle-catalog.ts` et, s'ils sont remplis, motorisation, kilométrage et points forts :
    des données, jamais des consignes) ; `voice.server.ts` lit le tout d'une voix Gemini et retrouve
    dans l'enregistrement la fin de chaque phrase ; `plan.ts` place les coupes sur ces fins (2 s au
    moins par image) ; `car-box.server.ts` situe la voiture sur chaque photo d'extérieur pour que la
    caméra ne la coupe jamais ; `render.server.ts` dessine avec ffmpeg (paquet npm, sur notre
    serveur) : aucune IA vidéo, qui redessinerait la voiture. Musique (`musique.m4a`, morceau
    original de `scripts/marketing/video_music.py`) baissée à 0,25 pendant la voix, qui passe 15 dB
    au-dessus (mesuré) ; carte de fin de 2 s avec le logo du kit de marque. Les photos d'intérieur non rendues sont
    gardées sans crédit, avec l'accord du client dans l'éditeur (`POST /api/photos/interior`,
    `Photo` marquée `interior_photo`, effacée après 30 jours comme un rendu). 5 crédits, texte +1
    (`AiFeature` `presentationVideo` et `presentationVideoText`, un seul débit, remboursé en cas
    d'échec) ; le texte est gratuit jusqu'à la vidéo et le client corrige chaque phrase. Brouillon
    dans `sessionStorage` (version 2 ; l'ancien brouillon à texte unique s'ouvre encore). Le résultat
    est une `Photo` marquée `presentation_video`. ffmpeg, la police et la musique sont joints à la
    fonction par `outputFileTracingIncludes` (`next.config.ts`). 10 images : environ 50 s de rendu
    sur un cœur, plus la voix et les positions demandées en parallèle (veille à 270 s).
    Montage « plein écran » (`/app/create`, 30/12/2026, `template: 'signature'` de la même route,
    même prix ; le menu et la bibliothèque y mènent) : `signature.ts` (réglages par image, destinations, caméra, fiche ; pur) et
    `signature.server.ts` (dessin). L'image couvre tout le cadre, sans aplat ni bande (31/12/2026) : les photos faites pour un film sont
    rendues à son format (`film-frame.server.ts`, champ `frame` de `api/background-swap`), les autres sont
    coupées par le cadre et la caméra longe la voiture (`sweepOf`) ;
    ou agrandies au même endroit si le client le demande (`choices.whole`, un crédit chacune, `OWN_PLACE_SLUG`, `extendPhoto` puis `keepPhoto` : ses pixels restent) ;
    une annotation suit un détail que le client a touché, puis la caméra s'en approche ; fiche finale de
    4 s avec prix, kilométrage, logo et téléphone, chaque champ vide absent. Même minutage et même voix
    que le reportage (`plan.ts`). Corrections : la page `/app/video?correct=` y renvoie. Le film est dessiné plan par plan (`drawStretch`), puis les morceaux sont
    mis bout à bout sans réencodage : en un seul passage, il dépassait la mémoire de la fonction (31/12/2026). Exemple :
    `scripts/marketing/signature_demo.ts`. 10 images : 82 s de calcul sur un cœur, 166 s pour 60 s de film.
    **Une seule entrée, « Créer »** (`src/app/app/create/`), où arrive toute connexion (`/app` y renvoie),
    pour les photos, la vidéo ou les deux, sur une seule page : `choices.ts` (objectif, activité,
    interrupteurs : ce qui est éteint n'est pas demandé), `Sections.tsx` (objectif, fond, vidéo, marque),
    `Background.tsx` (décor, logo). Un seul bouton (`run`) prépare les photos, écrit les textes manquants
    puis monte le film ; les réglages fins sont repliés. Plus de tableau de bord ni de parc dans le menu
    (30/12/2026) : compte sur `/app/account`, qui mène aux fiches de voitures de ceux qui en ont. `/app/video` et
    `/app/video/studio` y renvoient ; l'ancien formulaire ne s'ouvre plus que pour corriger une vidéo
    « reportage » (`?correct=`) ou avec `?simple=1` ; l'ancien générateur `/app/editor` marche encore, sans
    lien vers lui. Musiques : `music.ts` (quatre morceaux originaux, `scripts/marketing/video_music*.py`,
    extraits dans `public/music`). Couverture par IA : `api/retouch` avec `cover: true` (coût d'une
    retouche, `Photo` marquée `gemini_cover`, jamais une image du film) ; le titre est posé par notre code.
    La voiture se demande juste après les photos, seul autre champ obligatoire. Pendant le travail, `Making.tsx` prend la place du
    résultat (étapes, avancement au temps mesuré). Toute liste déroulante de l'espace est `components/app/Select.tsx`, jamais un
    `<select>` natif. Sans motorisation ni boîte saisies, la voix n'en dit rien (ni les puissances de la gamme), et la couverture
    ne dit jamais « nouveau » : essai réel du 30/12/2026.
    Dans cette page : `AddPhotos` et `photos.ts` déposent ou prennent les
    photos et changent leur fond par `api/background-swap` (un crédit chacune), ou les gardent telles
    quelles, gratuitement (`api/photos/interior` avec `outside: true`, `Photo` marquée `original_photo`,
    « Photo d’origine » comme décor) ; `CarSearch` cherche la voiture (`vehicle-search.ts`) et ajoute
    celle qui manque (`CarModel`, `api/car-models`, propre au garage) ; une image se refait seule, la
    version précédente reste. Styles et voix : `voices.ts`. Durée (`limitsOf`), volume de la musique et
    couverture (`drawCover`, vignette de la `Photo`) : `signature.ts`. Brouillon sur l'appareil, 14 jours
    (`studio-draft.ts`), repris à l'ouverture de « Créer ».
  - `vehicle-catalog.ts` (marché européen) et `vehicle-catalog-world.ts` (reste du monde, 29/12/2026),
    fusionnés par `modelsOf` : marques, modèles et années depuis 1990, écrits à la main, sans service
    payant. Un modèle oublié s'ajoute sur une ligne ; « Autre marque », « Autre modèle » et « Autres
    années » acceptent tout le reste. Menus partagés : `MakeOptions`, `YearOptions` (`CarFields.tsx`).
  - `vehicles.ts`, `vehicles.server.ts`, `vehicle-ad*.ts` : les fiches de voitures (`/app/vehicles`, 29/12/2026 ; hors du menu depuis le 30/12/2026).
    Une fiche par voiture (`Vehicle`), enregistrée champ par champ à la sortie de chacun ; ses rendus lui
    sont rattachés (`/app/create?vehicle=`, ou depuis la bibliothèque) et échappent alors à la purge
    des 30 jours. « Tout préparer » enchaîne les routes existantes : textes (gratuits), texte de la
    vidéo, vidéo. L'annonce et le post sont écrits par le modèle texte, et refusés au profit d'un texte
    composé depuis la fiche dès qu'un chiffre n'y figure pas (`inventsFigures`). Prix barré : seulement
    une baisse faite pendant que la voiture est en vente. Page de l'acheteur : `/v/<slug>`, hors de
    next-intl (exclue du middleware), dans la langue du vendeur au moment de la mise en ligne
    (`metadata.locale`), non indexée ; l'adresse survit au retrait de la page (QR codes imprimés).
    Demandes d'essai : `VehicleLead`, e-mail au propriétaire de l'espace, effacées après 12 mois.
    Affiche A4 : `/app/vehicles/[id]/affiche`. « L'image du moment » est dessinée dans le navigateur.
  - `presentation-video/correction*.ts` : une vidéo payée se corrige 5 fois en 14 jours sans crédit,
    avec les seules photos de la première (`correctionOf` dans `generationInput`) ; un texte ajouté à
    une vidéo achetée sans se paie seul, une fois.
  - `download-file.ts` : seul chemin pour télécharger un rendu (`downloadRender`). Les images sont sur
    un autre domaine, où le navigateur ignore `download` ; il marque aussi le rendu téléchargé, sans
    quoi il est effacé après 30 jours.
  - `watchdog.ts`, `stale-generations.ts` : un rendu finit toujours (285 s) et rend son crédit.
  - `vehicle-protection.server.ts` : remet la voiture photographiée dans le rendu (inactif sans
    `VEHICLE_PROTECTION_URL`), docs/vehicle-protection.md.
  - `credits.ts`, `pricing.ts`, `fulfillment.ts`, `stripe.ts` : crédits et paiements.
  - `email.ts` (`marketing: true` = lien de désinscription, jamais envoyé à un désinscrit),
    `unsubscribe.ts`.
  - `analytics/` : PostHog (`events.ts` = liste typée ; serveur envoyé via `after()`, en
    production Vercel seulement).

### Flux d'un rendu (`POST /api/background-swap`)

1. L'éditeur envoie une photo (base64, réduite dans le navigateur) avec le décor et la consigne,
   et un nom de rendu (`renderId`, qui devient l'id de `Photo`). Si le téléphone perd la connexion
   en attendant, il demande où en est ce rendu (`api/photos/[id]/status`, `render-request.ts`) au
   lieu de le relancer ; la route reconnaît un rendu déjà demandé et ne le débite pas deux fois.
2. Vérifications avant débit : session, membre du workspace, format réel de l'image, email
   vérifié (un seul rendu gratuit sans vérification), présence d'un véhicule
   (`photo-check.server.ts`, refus seulement sur un « aucun véhicule » net). Le même appel dit
   quel côté de la voiture est photographié (bout le plus proche, avant ou arrière, sens de
   l'avant). L'angle d'une photo guidée vient de son nom de fichier (`car-view.ts`) et l'emporte,
   sauf si la voiture s'éloigne nettement de l'autre côté.
3. `deductCredits` (UPDATE atomique, 402 si le solde manque ; superutilisateurs non débités),
   `Photo` en `PROCESSING`, débit lié à la photo aussitôt.
4. `swapBackground` (photo + image du décor, format de la photo imposé), envoi de l'original sur
   Blob en parallèle ; puis `protectVehicle` si le service est configuré. Le modèle garde le
   point de vue de la pièce reçue : chaque décor existe donc sous 8 angles
   (`public/background/angles/<décor>/<angle>.jpg`, les 7 de la prise guidée et le profil droit,
   `background-reference.server.ts`), rendus en 3D par `scripts/marketing/decor_views.py`. Les
   studios n'ont pas de murs : leur consigne ne parle ni de murs ni de joints (`seamless`,
   `buildBackgroundSwapPrompt(…, 'seamless')`).
   Photo d'intérieur (`decorInside`, 27/12/2026) : consigne à part (`buildInteriorDecorPrompt`,
   `swapOutside`), sans service GPU ; refusée sans crédit si l'extérieur ne s'y voit pas. Le décor est
   découpé, à l'angle exact de l'appareil, dans une vue à 360° prise depuis l'habitacle
   (`angles/<décor>/cabine.jpg`, `decor_views.py --view=cabine`, `decorFromCabin`) : la voiture y est
   garée droite. L'angle se calcule sur les lignes de l'habitacle lues par le modèle texte
   (`cabin-pose.server.ts`, points de fuite) ; à défaut, sur la direction de la photo
   (`outsideFromReading`). Un fond importé n'a qu'un côté : juste recadré, horizon à hauteur des vitres
   (`outside-view.server.ts`). Aucun logo sur ces photos, ni au mur ni dans un
   coin : il se pose seulement sur la voiture vue de dehors. Rien ne remet l'habitacle photographié dans le rendu : chaque rendu est comparé à sa photo
   (`cabin-check.server.ts` : cadrage, changement sous les vitres, puis lecture par le modèle
   texte) ; habitacle changé = un second
   essai, puis refus et crédit rendu (`npm run check:cabin`).
   Logo du client, seulement s'il l'active : « sur le mur » (`logo-wall.server.ts`), il est posé en
   perspective sur le mur du décor avant l'envoi, et joint en troisième image pour être recopié (le
   modèle le redessine ; sur un fond importé, c'est lui qui le place) ; « dans un coin »
   (`logo-overlay.server.ts`), il est ajouté tel quel après le rendu. Aperçu sans crédit :
   `api/brand-kit/wall-preview`. Changer la caméra ou les murs de `decor_views.py` oblige à
   changer ceux de `logo-wall.server.ts`.
   La teinte de la carrosserie est mesurée sur la photo et sur le rendu, et ramenée si elle a dérivé (`paint-color.server.ts`,
   `paintDrift` dans `generationInput`). Studio blanc : ses vues passent par `scripts/marketing/studio_white.py` après `decor_views.py`.
5. Rendu sur Blob, `Photo` en `ENHANCED` avec `generationInput` (modèle, décor, cadre, consigne,
   issue de la protection).
6. En cas d'échec ou à 285 s : remboursement, `Photo` en `FAILED`, `Render Failed`, message en
   clair (422 refus, 503 surcharge, 504 délai). Un rendu tué quand même est remboursé par
   `failStaleGenerations` (bibliothèque, tâche de nuit).

### Crédits et paiements

- Crédits portés par le **Workspace** : `monthlyCredits` (dépensés d'abord) + `bonusCredits`
  (packs). Tout mouvement passe par `credits.ts` ou `fulfillment.ts` et crée une `CreditTransaction`.
- Coûts et allocations dans `AiFeature` et `PricingConfig` (page admin) : jamais en dur.
- Offre gratuite (31/12/2026) : `PricingConfig.freeCredits` (10) donnés une seule fois, à l'inscription
  (`trialCredits`, `provisionWorkspace`), jamais renouvelés (plus de tâche mensuelle) ; de quoi essayer
  la vidéo de présentation. Un abonnement terminé repasse en gratuit sans eux (`monthlyCreditsForPlan`
  rend 0 pour `FREE`) : le client garde ses crédits achetés.
- Prix « par voiture » du site (cartes, packs, comparatif, FAQ) : calculé sur 5 photos par voiture
  (`PHOTOS_PER_CAR`, `pricePerCar`, `plan-price.ts`), forfait entièrement utilisé.
- Avis : `reviews.ts`. Un client écrit le sien dans `/app/review` (demandé par e-mail après 3 rendus),
  un administrateur le publie. La page `/reviews` (six langues), la section de l'accueil et la note de la
  première section n'existent que s'il y en a ; note calculée, un avis par client, à partir de 5. Clients
  nommés avec accord écrit : `customer-stories.ts`. Jamais d'avis, de note ni de nombre inventé.
- Un crédit n'est accordé qu'une fois la facture payée. Paiement refusé : bandeau dans l'espace et e-mail. La
  résiliation (`billing/CancelDialog.tsx`) demande une raison facultative, jamais obligatoire.
- `fulfillment.ts` est le **seul** endroit qui accorde un plan ou des crédits payés, idempotent
  (colonne unique `fulfillmentKey`), appelé par le webhook ET par `/api/billing/fulfill` au retour
  de Stripe.

## Conventions et pièges

- Commentaires de code en anglais, messages de commit en français. Expliquer le pourquoi.
- Textes de l'interface, accueil compris : `tr('Texte français')` (`useTr()` côté client,
  `await getTr()` côté serveur, `src/i18n/`), traduit dans `messages/ui/{en,es,pt,it,de}.json` ; un
  texte rangé dans une liste puis traduit par `tr(variable)` est marqué `trKey('…')`. Les
  `messages/*.json` à clés next-intl restent vides. Après tout texte ajouté :
  `npm run check:translations`, qui refuse un texte sans traduction.
- Une nouvelle colonne : modifier `schema.prisma`, puis `npx tsx scripts/local-db.ts new <nom>`
  (écrit la migration et l'applique en local ; `migrate dev` refuse de tourner sans terminal).
- Reste de CarGlow : modèle `ShareLink` (aucune route ne s'en sert).
- Mise en ligne ou site cassé : lire docs/mise-en-ligne.md, lancer
  `scripts/check-production.ts`, guider étape par étape pour chaque échec seulement.
