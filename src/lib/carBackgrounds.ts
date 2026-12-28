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
export const CAR_BACKGROUNDS = [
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

export type CarBackground = (typeof CAR_BACKGROUNDS)[number]

// The decors offered until 2026-11-24. Renders made then still carry their slug: the video page
// sorts the renders by decor and the library names it, so they are shown by name, not by slug.
const FORMER_BACKGROUNDS: Record<string, string> = {
  'garage-neon': trKey('Garage néon'),
  'hangar-industriel': trKey('Hangar industriel'),
  'parking-souterrain': trKey('Parking souterrain'),
  'piece-vide': trKey('Pièce vide moderne'),
}

/** The place a render shows, to tell whether two renders share it. */
export function decorName(style: string | null | undefined): string {
  return backgroundName(style) ?? (style || trKey('Personnalisé'))
}

/** The name to show for a render's `styleUsed` (a decor's slug, or the dealer's own background). */
export function backgroundName(style: string | null | undefined): string | null {
  if (!style) return null
  if (style === 'custom' || style === 'Fond personnalisé') return trKey('Votre propre fond')
  return CAR_BACKGROUNDS.find(bg => bg.slug === style)?.name ?? FORMER_BACKGROUNDS[style] ?? null
}
