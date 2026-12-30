# Blog et guides en six langues

Depuis le 17/12/2026, le blog et les guides photo existent en français, anglais (Royaume-Uni),
espagnol (Espagne), portugais (Portugal) et italien, et depuis le 28/12/2026 en allemand (Allemagne : mobile.de,
AutoScout24, Kleinanzeigen ; pages plus courtes que les anglaises, vouvoiement). Chaque langue a ses propres pages, écrites pour
son marché (plateformes, vocabulaire, règles locales) : ce ne sont pas des traductions mot à mot.

## Où sont les fichiers

| Langue | Blog | Guides | Adresse |
|---|---|---|---|
| fr | `content/blog/*.md` | `content/guides/*.md` | `/blog/<slug>`, `/guides/<slug>` |
| en, es, pt, it, de | `content/blog/<langue>/*.md` | `content/guides/<langue>/*.md` | `/<langue>/blog/<slug>` |

- Le nom du fichier est le slug, propre à chaque langue.
- `ref` (même valeur dans toutes les langues d'un même sujet) relie les versions : balises hreflang,
  plan du site, et menu des langues qui mène à la bonne traduction. Un sujet sans `ref` n'existe
  que dans sa langue (les 26 pages françaises d'origine).
- `categorie` d'un guide reste l'un des quatre noms français (`Photo et préparation`, `Studio et
  décors`, `Outils et IA`, `Annonces et diffusion`), affiché traduit.
- Liens internes avec le préfixe de la langue (`/en/guides/…`) et seulement vers des pages de la
  même langue. Une adresse française demandée sous une autre langue (`/en/blog/<slug-français>`)
  renvoie vers la page française.
- Fin de page obligatoire : titre de FAQ exact de la langue (`Questions fréquentes`, `Frequently
  asked questions`, `Preguntas frecuentes`, `Perguntas frequentes`, `Domande frequenti`,
  `Häufige Fragen`), puis
  `---` et un paragraphe en italique (appel à l'action). Encadré terrain : `Retour de terrain`,
  `From the field`, `Desde el terreno`, `No terreno`, `Dal campo`,
  `Aus der Praxis`.
- Un article de blog dont le titre dépasse 65 caractères a un `meta_title` plus court (65 au plus),
  affiché par les moteurs de recherche ; la page garde `title`.
- Pas de tiret cadratin, pas de chiffre ni de témoignage inventé, pas de prix.
- Une page française reçoit les contrôles de style complets si elle a une `ref` et une date à
  partir du 17/12/2026 (`isNew` dans `scripts/check-content.ts`) : les anciennes pages françaises,
  qui ont reçu une `ref` le 29/12/2026 pour leur version allemande, n'y sont pas soumises.
- Noms allemands des décors, comme dans l'éditeur : Heller Showroom, Schwarzes Studio, Weißes
  Studio, Showroom am Abend.

## Images, vidéos et invitations à essayer dans le texte

- Image ou vidéo : seule dans son paragraphe, `![texte alternatif](/blog/video/x.webp "légende")`.
  Un `.mp4` s'affiche avec lecteur ; son image d'attente est le `.webp` du même nom. Fichier absent
  ou texte alternatif vide : le build échoue.
- Exemple réel, depuis le 29/12/2026 : le Nissan X-Trail de `public/examples/x-trail/` (vraies photos
  CC0, passants floutés, vrais rendus Studio noir), dans les articles et les guides des six langues.
  La légende finit par « Photo : Tokumeigakarinoaoshima, Wikimedia Commons, CC0. » dans la langue de
  la page ; les pages sur les formats et la vidéo prennent `formats-<langue>.webp`.
- Un paragraphe entièrement en italique devient une invitation avec le bouton d'essai, au milieu du
  texte comme à la fin. Ne pas y promettre une vidéo offerte : l'offre porte sur les premiers rendus.

## Contrôle

`npm run check:content` (ou `CONTENT_LOCALES=en npx tsx scripts/check-content.ts` pour une langue) :
frontmatter, liens internes, images, FAQ, appel à l'action, sujets auxquels il manque une langue.
Le build refait les contrôles de base et échoue sur une page invalide.

## Images

Les nouvelles pages utilisent les vrais rendus du dépôt (`public/compare/<voiture>/<décor>.webp`)
et des grilles 2×2 faites à partir d'eux (`public/guides/images/grille-*.webp`), sans appel payant.
Les photos « avant » sont des exemples générés : les légendes le disent.
