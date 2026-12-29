// The two texts of a car, ready to paste: the ad of the listing sites and the social post. Written by
// the text model when it answers (vehicle-ad.server.ts), otherwise put together here from the sheet
// alone. Pure: checked by scripts/check-vehicles.ts.
import type { Tr } from '@/i18n/tr-core'
import { trKey } from '@/i18n/tr-core'
import { carTitle, formatMileage, formatPrice, TRUST_POINTS } from './vehicles'

export interface AdCar {
  make: string; model: string; year: number
  engine: string | null; mileage: number | null; price: number | null
  highlights: string | null; flaws: string | null; trustPoints: readonly string[]
  dealer: string | null; phone: string | null; address: string | null
}
export interface AdTexts { ad: string; post: string }

const tag = (s: string) => `#${s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')}`

/** Every line comes from the sheet: nothing is said that the dealer did not write. */
export function plainTexts(car: AdCar, tr: Tr): AdTexts {
  const title = `${carTitle(car)}${car.engine ? ` ${car.engine}` : ''}`
  const facts = [tr('Année : {0}', [car.year]), car.mileage !== null && tr('Kilométrage : {0}', [formatMileage(car.mileage, tr)]), car.price !== null && tr('Prix : {0}', [formatPrice(car.price, tr)])].filter(Boolean)
  const trust = TRUST_POINTS.filter(t => car.trustPoints.includes(t.id)).map(t => tr(t.label))
  const contact = [car.dealer, car.address, car.phone].filter(Boolean).join('\n')
  const ad = [
    title,
    facts.join('\n'),
    car.highlights,
    trust.map(t => `- ${t}`).join('\n'),
    car.flaws && `${tr('État, en toute transparence :')}\n${car.flaws}`,
    [tr('Visible sur rendez-vous.'), contact].filter(Boolean).join('\n'),
  ].filter(Boolean).join('\n\n')
  const line = [car.year, car.mileage !== null && formatMileage(car.mileage, tr), car.price !== null && formatPrice(car.price, tr)].filter(Boolean).join(' · ')
  const post = [
    `${title}\n${line}`,
    car.highlights,
    trust.length > 0 && trust.join(' · '),
    tr('Contactez-nous pour la voir et l’essayer.'),
    [tag(car.make), tag(car.model), tr('#voitureoccasion')].filter(t => t.length > 1).join(' '),
  ].filter(Boolean).join('\n\n')
  return { ad, post }
}

/** The runs of digits of a text, « 12 990 » and « 12.990 » read as 12990. */
const figures = (s: string) => (s.replace(/(\d)[\s.,\u00a0\u202f'’](?=\d{3}(?!\d))/g, '$1').match(/\d+/g) ?? [])

/** A figure the sheet does not hold is a figure made up: the text is not used. */
export function inventsFigures(text: string, car: AdCar): boolean {
  const known = new Set(figures(JSON.stringify(car)))
  return figures(text).some(f => !known.has(f))
}

export const AD_ERROR = trKey('Les textes n’ont pas pu être écrits. Réessayez.')
