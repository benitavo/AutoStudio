// One field to find a car: « clio 2019 », « bmw serie 3 », « 308 ». Searched in the catalogue and in
// the cars the garage added itself (CarModel). Pure: the form and the route share it, checked by
// scripts/check-vehicle-search.ts.
import { trKey } from '@/i18n/tr-core'
import { COMMON_MAKES, MAKES, modelsOf } from './vehicle-catalog'

export interface OwnCar { make: string; model: string; year: number | null; engine: string | null; fuel: string | null; gearbox: string | null }
export interface FoundCar {
  make: string
  model: string
  from: number
  /** Null: still on sale. */
  to: number | null
  /** The year typed, when the car was sold then. */
  year: number | null
  /** Added by the garage, with what it knows of it. */
  own: OwnCar | null
}

export const FUELS = [trKey('Essence'), trKey('Diesel'), trKey('Hybride'), trKey('Hybride rechargeable'), trKey('Électrique'), trKey('GPL')] as const
export const GEARBOXES = [trKey('Manuelle'), trKey('Automatique')] as const

/** Without case, accents nor punctuation: « Série 3 » and « serie-3 » are the same. */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const carKey = (car: { make: string; model: string; engine?: string | null }) => [car.make, car.model, car.engine ?? ''].map(plain).join('|')

let index: { make: string; model: string; from: number; to: number | null; name: string }[] | null = null
const catalogue = () => (index ??= MAKES.flatMap(make => modelsOf(make).map(m => ({ make, model: m.name, from: m.from, to: m.to, name: plain(m.name) }))))

/** Whether the catalogue has this very model, however it is typed. */
export const inCatalogue = (make: string, model: string) => catalogue().some(c => plain(c.make) === plain(make) && c.name === plain(model))

/** The cars a few words may mean, the likeliest first. */
export function searchCars(query: string, own: readonly OwnCar[] = [], limit = 8, now = new Date().getFullYear()): FoundCar[] {
  const words = plain(query).split(' ').filter(Boolean)
  const search = (terms: string[], y: number | null): FoundCar[] => {
    if (terms.join('').length < 2) return []
    const found: { car: FoundCar; score: number }[] = []
    const consider = (car: FoundCar, name: string, more = '') => {
      const make = plain(car.make).split(' ')
      const parts = [...make, ...name.split(' '), ...more.split(' ')]
      // Every word typed starts a word of the car's name: « mus » finds Mustang, not Lexus.
      if (!terms.every(t => parts.some(p => p.startsWith(t)))) return
      const rest = terms.filter(t => !make.some(p => p.startsWith(t))).join(' ')
      const outOfDate = y !== null && !car.own && car.year === null
      found.push({ car, score: (car.own ? 6 : 0) + (rest && name === rest ? 5 : rest && name.startsWith(rest) ? 2 : 0) + (COMMON_MAKES.includes(car.make) ? 2 : 0) - (outOfDate ? 4 : 0) - name.length / 40 })
    }
    for (const o of own) consider({ make: o.make, model: o.model, from: o.year ?? 1990, to: null, year: y ?? o.year, own: o }, plain(o.model), plain(o.engine ?? ''))
    for (const c of catalogue()) consider({ make: c.make, model: c.model, from: c.from, to: c.to, year: y !== null && y >= c.from && y <= (c.to ?? now) + 1 ? y : null, own: null }, c.name)
    return found.sort((a, b) => b.score - a.score).slice(0, limit).map(f => f.car)
  }
  // As typed first: « Peugeot 2008 » is a model, not a year.
  const whole = search(words, null)
  if (whole.length) return whole
  const year = words.findLast(w => /^(19|20)\d\d$/.test(w) && Number(w) >= 1990 && Number(w) <= now + 1)
  return year ? search(words.filter((_, i) => i !== words.lastIndexOf(year)), Number(year)) : []
}
