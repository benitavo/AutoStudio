// The editor's four backgrounds. Since 2026-11-24, premium empty showrooms and studios generated
// for AutoStudio (scripts/marketing/render.ts --scene=fond-*), so their rights are clear; the
// former ones (neon garage, hangar, car park, empty room) looked cheap.
//
// What the model receives (2026-12-14): the model keeps the viewpoint of the room picture it gets,
// so a showroom photographed head-on put a car seen in three-quarter view askew to its walls and
// floor joints. A showroom therefore also has `angled`: the same style of room seen at an angle,
// its long walls (the glass) running off to the right, made once (a car generated parked along the
// glass, then removed: scripts/marketing, ASSETS.md); its mirror serves a car running off to the
// left (background-reference.server.ts). `image` stays the head-on room, for a car seen from the
// front, the side or the back, and the editor's thumbnail. A seamless studio has no wall or joint
// to align with (`angled: null`), and `seamless` keeps the parking clause, which speaks of walls
// and joints, out of its prompt (carPrompts.ts).
export const CAR_BACKGROUNDS = [
  {
    slug: 'showroom-lumiere',
    name: 'Showroom lumière',
    desc: 'Showroom vitré, sol de pierre clair, lumière du jour',
    image: '/background/showroom-lumiere.jpg',
    /** What the editor shows: a car already parked in this decor (an AutoStudio render). */
    example: '/compare/citadine/showroom-lumiere-md.webp',
    angled: '/background/showroom-lumiere-biais.jpg',
    seamless: false,
  },
  {
    slug: 'studio-noir',
    name: 'Studio noir',
    desc: 'Studio photo, fond noir infini, grande boîte à lumière',
    image: '/background/studio-noir.jpg',
    /** What the editor shows: a car already parked in this decor (an AutoStudio render). */
    example: '/compare/citadine/studio-noir-md.webp',
    angled: null,
    seamless: true,
  },
  {
    slug: 'studio-blanc',
    name: 'Studio blanc',
    desc: 'Cyclorama blanc, lumière douce, rendu catalogue',
    image: '/background/studio-blanc.jpg',
    /** What the editor shows: a car already parked in this decor (an AutoStudio render). */
    example: '/compare/citadine/studio-blanc-md.webp',
    angled: null,
    seamless: true,
  },
  {
    slug: 'showroom-nuit',
    name: 'Showroom du soir',
    desc: 'Béton ciré, bois et éclairages LED chaleureux',
    image: '/background/showroom-nuit.jpg',
    /** What the editor shows: a car already parked in this decor (an AutoStudio render). */
    example: '/compare/citadine/showroom-nuit-md.webp',
    angled: '/background/showroom-nuit-biais.jpg',
    seamless: false,
  },
] as const

export type CarBackground = (typeof CAR_BACKGROUNDS)[number]
