# Direction artistique : « Croquis », aux couleurs de VirtuAuto

Refonte du 14/12/2026, reprise de la mise en forme du site de Florelis (`HomeCroquis`). Elle
remplace « Clair, photos en vedette » (13/12), jugée trop générique. Le site garde son contenu ;
seules la forme et les images changent.

## Principe

Le site vend une image : la photo de parc d'un garagiste devenue photo de showroom. Il se lit
comme un carnet d'atelier :

- un papier crème ;
- des titres étroits et serrés ;
- de vrais rendus, posés à plat ;
- des notes en italique et des flèches au stylo, qui montrent ce qu'il faut regarder.

L'ambre du logo ne sert qu'à l'action. Les galeries de voitures, l'appel final et le pied de
page sont sur l'encre.

## L'accueil : un showroom sombre (30/12/2026)

L'accueil a sa propre mise en scène, demandée le 30/12/2026 (« bien stylée », niveau premium) ; les
autres pages restent sur le papier.

- **La pièce** : `as-night` (`#0B0C0F`), en-tête compris (`SiteHeader`, seulement sur `/`). Le papier
  revient pour ce qui se lit : tarifs, questions, guides.
- **Les voitures** : très grandes, jusqu'au bord de l'écran, sans cadre. Les rendus en studio noir se
  fondent dans la pièce par un masque sur leurs bords (prise de rendez-vous). C'est le
  seul usage permis des dégradés, avec le voile qui rend lisible un texte posé sur une photo.
- **Les titres** : `H2_HOME`, 80 px sur ordinateur, 44 px sur téléphone, interlignage 0,95.
- **Le haut de page** (`Hero`, revu le 30/12/2026, texte le 31/12/2026) : à gauche, la promesse en
  petite ligne sable (« Plus vos voitures sont vues, plus elles se vendent. »), l'accroche en titre (le
  temps pour mettre chaque voiture sur les réseaux), une phrase qui dit tout l'outil et les réseaux, un
  bouton qui dit l'action (« Préparer ma première voiture »), la gratuité dessous ; à droite, une seule voiture, photo et rendu sous la poignée du comparateur,
  les quatre bords fondus dans la pièce. L'image s'arrête avant le bord de l'écran, voiture entière.
  Section et en-tête de l'accueil plus larges que le reste (jusqu'à 120 rem) ; le titre grandit avec l'écran.
  Refusés ici : un film, une image collée au bord droit de l'écran, une rangée de trois photos.
- **Le chemin** (`Journey`) : la vidéo dans un téléphone, debout dans le showroom du soir, puis quatre
  étapes d'une ligne chacune, en ton commercial, sur une seule ligne ambre qui traverse l'écran. Sur téléphone, la ligne se fait glisser.
- Toujours interdits : néon, glitch, halo coloré, voiture flottante, bloc vide affiché au visiteur.

## Palette (`as-*`, `tailwind.config.ts`)

| Rôle | Jeton | Valeur | Usage |
|---|---|---|---|
| Encre | `as-ink` | `#15171A` | texte, bandes sombres, pied de page |
| Pièce sombre | `as-night` | `#0B0C0F` | accueil : en-tête et bandes sombres |
| Papier | `as-cream` | `#F2EFE6` | fond des pages |
| Surface | `as-surface` | `#FFFFFF` | cartes, formulaires, bandes claires |
| Filet | `as-line` | `#DEDAD0` | bordures, séparations entre sections |
| Gris texte | `as-muted` | `#4A4F57` | textes secondaires |
| Action | `as-action` (survol `as-action-hover` `#E0952A`) | `#F2A93B` | boutons principaux, pastilles des notes |
| Sable | `as-sand` | `#EBCB94` | accent clair sur l'encre (notes, focus) |
| Ambre texte | `as-amber` | `#7A4505` | liens sur fond clair |

Contrastes mesurés (WCAG, texte) :

- encre sur crème : 15,6 ;
- gris sur crème : 7,2 ;
- encre sur action : 9,0 ;
- ambre sur crème : 6,8 ;
- sable sur encre : 11,5 ;
- crème à 70 % sur encre : 8,1.

L'action et le sable ne sont jamais du texte sur fond clair, et l'action ne porte jamais de
texte blanc. Les erreurs sont en `#8A2A1C` sur `#FDF1EF`. L'application suit la même palette, et
les variables shadcn (`--primary`, `--border`…) y renvoient.

## Typographie (`src/lib/fonts.ts`)

- **Titres** : Archivo à 75 % de largeur, graisse 800, interlignage 1. Le fichier
  `archivo-75-latin.woff2` (licence OFL) est hébergé avec le site. Les classes de titre sont dans
  `src/components/croquis/styles.ts` (`H2`, `H3`) : 40 px sur téléphone, 56 px au-delà.
  Pendant le chargement, `Archivo Condensed Fallback` (Arial réduite) occupe la même largeur, pour
  que la page ne saute pas.
- **Texte** : Inter, partout (site et application).
- **Notes** : Inter en italique (sa vraie italique, chargée par `note` dans `src/lib/fonts.ts`),
  classe `NOTE`, 17 px, seulement pour une légende ou une note courte à côté d'une image. Jamais
  pour un paragraphe ni un bouton. `text-pretty` évite un mot seul en dernière ligne. L'italique
  n'est chargée que par les pages publiques et les pages de connexion. Le 14/12/2026, une écriture
  d'architecte puis un marqueur ont été essayés et refusés : les notes restent dans la police du
  site.
- Typographie française : `fr()` (`src/lib/typo.ts`) met l'espace insécable avant `? ! : ; »` et
  après `«`.
- Pas d'étiquette en capitales au-dessus des titres, pas de barre décorative.

## Composants croquis (`src/components/croquis/`)

- `HandArrow` : flèche au stylo, dans quatre directions, décorative (`aria-hidden`).
- `HeroPhotoDrop` : la zone de dépôt, dans l'appel final de l'accueil.
  - La photo est vérifiée (`validatePhotoFile`, 20 Mo au plus) puis gardée dans le navigateur
    (`pending-upload.ts`, IndexedDB, 24 h, lue une fois).
  - L'éditeur l'ouvre après l'inscription ou la connexion.
- `styles.ts` : les classes communes (`NOTE`, `H2`, `H3`, `SOFT`, `RULE`, `TEXT_LINK`).

## Mise en page

- Conteneur `.page-container` : 1280 px au plus, marges `clamp(20px, 4vw, 48px)`. Rythme des
  sections : `.section-y`.
- Bandes (`Band`) :
  - `white` : le papier, avec un filet au-dessus ;
  - `atelier` : la surface blanche ;
  - `showroom` : l'encre, avec la classe `on-ink`, qui passe le focus en sable.
- Coins : 2 px pour les images (`rounded-img`), 4 px pour les cartes et les boutons
  (`rounded-card`).
- En-tête collant sur le papier, 64 px (`--header-h`). Le bouton « Essai gratuit » est toujours
  visible. Les ancres tombent sous l'en-tête (`scroll-margin-top`).
- Le bandeau d'appel des pages (`CtaBand`) est en encre, collé au pied de page par un filet.
- Pages de connexion : formulaire sur le papier, à droite un vrai rendu avec sa photo d'origine
  et une légende en italique.
- Menu des langues (`LanguageSelect`, 30/12/2026) : dessiné par le site, jamais la liste native du
  système. Clair sur le papier, encre sur les bandes sombres (`dark`), code seul dans l'en-tête
  (`compact`), coche ambre sur la langue en cours ; il s'ouvre vers le haut quand la place manque.
- Boutons `.btn` hauts d'au moins 44 px ; focus visible partout (encre sur le papier, sable sur
  l'encre).
- Scroll natif. Le défilement doux ne sert qu'aux ancres et il est coupé en
  `prefers-reduced-motion`.

## Animation

Mouvements automatiques, coupés en `prefers-reduced-motion` :

- la vidéo d'exemple (`PresentationPlayer`, section `#video` des fonctionnalités), et la vidéo
  récapitulative de l'accueil (`Journey`, `#parcours`, 30/12/2026),
  tournent en boucle sans le son quand la moitié est à l'écran, et s'arrêtent quand elle en sort
  (29/12/2026). Une affiche derrière un bouton de lecture ne montrait pas ce que fait la vidéo.
  Le bouton « Écouter avec le son » la reprend du début avec la voix et les commandes.
- la galerie du bas de l'accueil (`VideoStrip`, `#exemples-videos`, 29/12/2026), présentée comme
  celle de videotour.ai : une rangée sans fin de cartes d'une seule taille qui défile seule (environ
  45 px par seconde), fondue aux deux bords, chaque vidéo sans le son, une étiquette dessous, et un
  sélecteur Vertical / Paysage. Depuis le 31/12/2026, plus proche de son modèle et mise en showroom :
  la pièce sombre de l'accueil éclairée d'en haut par une lumière chaude, titre centré, cartes aux
  coins de 12 px posées sur un sol (un filet sable, une lumière sous chaque carte), une pastille par
  voiture (« Citadine », « Pick-up »…) puis son décor et ses réglages, et un interrupteur « YouTube ⇄
  Instagram / TikTok » (marques des réseaux en crème, interrupteur à l'ambre de l'action). Pas de
  reflet en miroir : il retournait le texte incrusté dans les vidéos. Elle s'arrête sous la souris, au focus, quand une vidéo passe au son,
  et avec le bouton « Arrêter le défilement » (WCAG 2.2.2). En mouvement réduit, elle ne bouge pas
  et se fait défiler au doigt.

Le reste répond à une action du visiteur.

## Images

- Chaque image de voiture est un vrai rendu VirtuAuto, fait avec le prompt et le modèle du
  produit (`scripts/marketing/render.ts`). Un rendu n'est retenu que si la voiture n'a pas bougé
  (`compare_assets.py`). Origine de chaque fichier : ASSETS.md.
- La voiture est posée droite dans la pièce : ses flancs sont parallèles ou perpendiculaires aux
  murs, et ses roues sont posées sur le sol. Pour cela, une voiture vue de trois quarts reçoit le
  showroom vu sous le même angle (`background-reference.server.ts`).
- Les photos « avant » sont des exemples générés, sans marque ni plaque lisible. Les pages le
  disent (`EXAMPLES_NOTE`).
- Formats : `webp` en 720, 1000 et 2000 px avec `srcSet`, vignettes en 240 px.

## Interdits

- Chiffres non sourcés, logos clients, compteurs, avis ou paroles de fondateur inventés. Les avis
  viennent seulement de `getPublicTestimonials` (avis réels approuvés) et de
  `src/lib/customer-stories.ts` (clients nommés qui ont donné leur accord écrit).
- Promesses invérifiables :
  - « hébergé en France » ou « en Europe » ;
  - « Conçu en France » (l'éditeur est au Portugal) ;
  - délais de réponse ;
  - « le plus choisi », « Recommandé » (on écrit « Notre conseil ») ;
  - « HT » ;
  - durée de promotion inventée.
- Dégradés (sauf les masques et voiles de l'accueil, plus haut), halos, glassmorphism, grain, emojis, étincelles « IA ».
- Animations d'apparition à chaque section, sections collantes géantes.
- Une police manuscrite ou « marqueur » ; l'italique des notes pour un paragraphe, un bouton ou
  un prix.
