import { ANGLED_BACKGROUNDS } from './carBackgrounds'
import { trKey } from '@/i18n/tr-core'

// The examples the marketing pages show: real VirtuAuto renders of sample "before" photos
// (public/compare/<car>/), made with the product's prompt and model, each checked to keep the car
// exactly where it was photographed (scripts/marketing/compare_assets.py). The "before" photos
// were generated for the demonstration (a city car and premium cars), shot the way a dealer would on the lot, without any brand
// or readable plate: the pages say so wherever they show them.

// The four decors the site's renders were made in; the editor offers more (carBackgrounds.ts).
export type DecorSlug = (typeof ANGLED_BACKGROUNDS)[number]['slug']

export const DECORS: { slug: DecorSlug; name: string; desc: string }[] = ANGLED_BACKGROUNDS.map(b => ({
  slug: b.slug,
  name: b.name,
  desc: b.desc,
}))

// Names (cars and decors) are French keys, translated where they are shown (tr).
export const SHOWCASE_CARS = [
  { id: 'citadine', name: trKey('Citadine') },
  { id: 'sportive', name: trKey('Compacte sportive') },
  { id: 'berline', name: trKey('Berline électrique') },
  { id: 'suv', name: trKey('SUV') },
] as const

export type CarId = (typeof SHOWCASE_CARS)[number]['id']

// Combinations whose render was refused (the model turned the car or added a badge): not offered
// rather than shown wrong. The SUV in the daylight showroom was turned by 4° on both draws of
// 2026-12-14 (the coupé, out of the gallery since 2026-12-13, lost that one too).
const MISSING: Partial<Record<CarId, DecorSlug[]>> = { suv: ['showroom-lumiere'] }

export function decorsFor(car: CarId): DecorSlug[] {
  return DECORS.map(d => d.slug).filter(d => !MISSING[car]?.includes(d))
}

export function decorName(slug: DecorSlug): string {
  return DECORS.find(d => d.slug === slug)?.name ?? slug
}

export function carName(id: CarId): string {
  return SHOWCASE_CARS.find(c => c.id === id)?.name ?? id
}

/** A picture of the comparator set: 'before' or a decor, with its 720, 1000 and 2000 px files (720 is what a phone needs). */
export function comparePicture(car: CarId, name: 'before' | DecorSlug) {
  const base = `/compare/${car}/${name}`
  return { src: `${base}.webp`, srcSet: `${base}-md.webp 720w, ${base}-sm.webp 1000w, ${base}.webp 2000w` }
}

export function compareThumb(car: CarId, name: 'before' | DecorSlug) {
  return `/compare/${car}/thumb-${name}.webp`
}

export const EXAMPLES_NOTE = trKey(
  "Vrais rendus VirtuAuto, montrés entiers et sans retouche. Les photos de départ sont des exemples générés pour la démonstration, prises comme un garagiste le ferait sur son parc ; les voitures ne portent aucune marque.")
