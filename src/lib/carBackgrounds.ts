import { trKey } from '@/i18n/tr-core'

// The editor's four backgrounds. Since 2026-11-24, premium empty showrooms and studios generated
// for VirtuAuto (scripts/marketing/render.ts --scene=fond-*), so their rights are clear; the
// former ones (neon garage, hangar, car park, empty room) looked cheap.
//
// What the model receives (2026-12-25): the model keeps the viewpoint of the room picture it gets,
// so every decor also exists seen from each side of the car, same height and distance as the guided
// shoot (public/background/angles/<slug>/<view>.jpg, background-reference.server.ts). Those rooms
// are modelled in 3D after these four decors (scripts/marketing/decor_views.py). `image` is the
// decor's own picture. `seamless`, a studio without walls or joints, keeps the parking clause, which
// speaks of them, out of its prompt (carPrompts.ts).
const ANGLED = [
  {
    slug: 'showroom-lumiere',
    name: 'Showroom lumière',
    desc: 'Showroom vitré, sol de pierre clair, lumière du jour',
    image: '/background/showroom-lumiere.jpg',
    /** What the editor shows: a car already parked in this decor (a VirtuAuto render). */
    example: '/compare/citadine/showroom-lumiere-md.webp',
    seamless: false,
  },
  {
    slug: 'studio-noir',
    name: 'Studio noir',
    desc: 'Studio photo, fond noir infini, grande boîte à lumière',
    image: '/background/studio-noir.jpg',
    /** What the editor shows: a car already parked in this decor (a VirtuAuto render). */
    example: '/compare/citadine/studio-noir-md.webp',
    seamless: true,
  },
  {
    slug: 'studio-blanc',
    name: 'Studio blanc',
    desc: 'Cyclorama blanc, lumière douce, rendu catalogue',
    image: '/background/studio-blanc.jpg',
    /** What the editor shows: a car already parked in this decor (a VirtuAuto render). */
    example: '/compare/citadine/studio-blanc-md.webp',
    seamless: true,
  },
  {
    slug: 'showroom-nuit',
    name: 'Showroom du soir',
    desc: 'Béton ciré, bois et éclairages LED chaleureux',
    image: '/background/showroom-nuit.jpg',
    /** What the editor shows: a car already parked in this decor (a VirtuAuto render). */
    example: '/compare/citadine/showroom-nuit-md.webp',
    seamless: false,
  },
] as const

// Added on 2026-12-29 from pictures Benoit chose. Three of them are outdoors, which the 3D rooms of
// decor_views.py cannot model: the model gets the decor's picture, as it gets a dealer's own
// background, whatever side the car is seen from. Those with `views` were also drawn from every side
// of the car by an image tool (Muse, 2026-12-30), public/background/angles/<slug>/<view>.jpg: each
// photo then gets the one of its own side. Not being 3D rooms, they have no cabin view nor a measured
// wall for the logo: the model hangs it, as on a dealer's background. Their `example` is the city car
// rendered in it by the product's prompt (render.ts citadine <slug> --tag=s1, 2026-12-29), the whole
// render: not framed on the photo like the comparator's. They stay out of the site's examples and comparator
// (carStyles.ts, showcase.ts), which show real renders in the four decors above.
const SINGLE = [
  {
    slug: 'galerie-blanche',
    name: 'Galerie blanche',
    desc: 'Mur blanc arrondi, sol de béton clair, lumière douce',
    image: '/background/galerie-blanche.jpg',
    example: '/background/example-galerie-blanche.webp',
    views: true,
    seamless: true,
  },
  {
    slug: 'studio-sable',
    name: 'Studio sable',
    desc: 'Fond arrondi beige, lumière chaude et douce',
    image: '/background/studio-sable.jpg',
    example: '/background/example-studio-sable.webp',
    views: true,
    seamless: true,
  },
  {
    slug: 'studio-led',
    name: 'Studio LED',
    desc: 'Studio noir, lignes de lumière au plafond, sol brillant',
    image: '/background/studio-led.jpg',
    example: '/background/example-studio-led.webp',
    views: true,
    seamless: false,
  },
  {
    slug: 'hall-jardin',
    name: 'Hall sur jardin',
    desc: 'Grand hall, baies vitrées sur un jardin, bois clair',
    image: '/background/hall-jardin.jpg',
    example: '/background/example-hall-jardin.webp',
    views: true,
    seamless: false,
  },
  {
    slug: 'atelier-blanc',
    name: 'Atelier blanc',
    desc: 'Briques blanches, établi, grandes fenêtres sur la verdure',
    image: '/background/atelier-blanc.jpg',
    example: '/background/example-atelier-blanc.webp',
    views: true,
    seamless: false,
  },
  {
    slug: 'parvis-moderne',
    name: 'Parvis moderne',
    desc: 'Dalles de pierre devant un bâtiment vitré, en plein jour',
    image: '/background/parvis-moderne.jpg',
    example: '/background/example-parvis-moderne.webp',
    views: true,
    seamless: false,
  },
  {
    slug: 'parking-affaires',
    name: 'Parking d’affaires',
    desc: 'Parking arboré au pied d’immeubles de bureaux',
    image: '/background/parking-affaires.jpg',
    example: '/background/example-parking-affaires.webp',
    views: true,
    seamless: false,
  },
  {
    slug: 'terrasse-mer',
    name: 'Terrasse vue mer',
    desc: 'Terrasse de pierre claire face à la Méditerranée',
    image: '/background/terrasse-mer.jpg',
    example: '/background/example-terrasse-mer.webp',
    views: true,
    seamless: false,
  },
] as const

/** The decors modelled in 3D (decor_views.py): a picture for every side of the car, a cabin view and
 *  a measured wall for the logo. */
export const ANGLED_BACKGROUNDS = ANGLED
/** Every decor the editor offers. */
export const CAR_BACKGROUNDS = [...ANGLED, ...SINGLE] as const

export type CarBackground = (typeof CAR_BACKGROUNDS)[number]
export type AngledBackground = (typeof ANGLED)[number]

/** Whether this decor is one of the 3D rooms (cabin view, logo on a measured wall). */
export function isModelledRoom(slug: string): boolean {
  return ANGLED.some(b => b.slug === slug)
}

/** Whether this decor exists seen from every side of the car (background/angles/<slug>/<view>.jpg),
 *  modelled in 3D or drawn, or as one picture only. */
export function hasAngles(slug: string): boolean {
  return isModelledRoom(slug) || SINGLE.some(b => b.slug === slug && 'views' in b && b.views)
}

// The decors offered until 2026-11-24. Renders made then still carry their slug: the video page
// sorts the renders by decor and the library names it, so they are shown by name, not by slug.
const FORMER_BACKGROUNDS: Record<string, string> = {
  'garage-neon': trKey('Garage néon'),
  'hangar-industriel': trKey('Hangar industriel'),
  'parking-souterrain': trKey('Parking souterrain'),
  'piece-vide': trKey('Pièce vide moderne'),
}

/** The place a render shows, to tell whether two renders share it. */
/** Not a decor: the photo keeps its place, made larger to fill the film (background-swap, EXTEND_PROMPT). */
export const OWN_PLACE_SLUG = 'lieu-origine'
/** The decor of a photo kept in its own place, made larger or not (api/photos/interior). */
export const OWN_PLACE = trKey('Photo d’origine')

export function decorName(style: string | null | undefined): string {
  if (style === OWN_PLACE_SLUG) return OWN_PLACE
  return backgroundName(style) ?? (style || trKey('Personnalisé'))
}

/** The name to show for a render's `styleUsed` (a decor's slug, or the dealer's own background). */
export function backgroundName(style: string | null | undefined): string | null {
  if (!style) return null
  if (style === 'custom' || style === 'Fond personnalisé') return trKey('Votre propre fond')
  return CAR_BACKGROUNDS.find(bg => bg.slug === style)?.name ?? FORMER_BACKGROUNDS[style] ?? null
}
