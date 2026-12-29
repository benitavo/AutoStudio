// The cars of a dealer's stock (« Mon parc »): what a sheet holds, how it is read from a request, and
// how a car is named. One sheet per car, filled in once, feeds the renders, the video, the ad and
// the buyer's page. Pure: shared by the pages, the routes and scripts/check-vehicles.ts.
import { parseLocale } from '@/i18n/detect'
import type { Locale } from '@/i18n/routing-config'
import { trKey, type Tr } from '@/i18n/tr-core'

/** Where a car stands, in the order of its life at the dealer's. */
export const STATUSES = [
  { id: 'DRAFT', label: trKey('En préparation') },
  { id: 'LISTED', label: trKey('En vente') },
  { id: 'RESERVED', label: trKey('Réservée') },
  { id: 'SOLD', label: trKey('Vendue') },
] as const
export type Status = (typeof STATUSES)[number]['id']
export const isStatus = (v: unknown): v is Status => STATUSES.some(s => s.id === v)
/** READY and ARCHIVED exist in the database from before this page: shown as the nearest one. */
export const statusOf = (raw: string): Status => (isStatus(raw) ? raw : raw === 'ARCHIVED' ? 'SOLD' : 'DRAFT')

/** What reassures a buyer. The dealer ticks what is true of this car; nothing is ticked for them. */
export const TRUST_POINTS = [
  { id: 'service_book', label: trKey('Carnet d’entretien') },
  { id: 'invoices', label: trKey('Factures d’entretien') },
  { id: 'inspection', label: trKey('Contrôle technique à jour') },
  { id: 'one_owner', label: trKey('Première main') },
  { id: 'warranty', label: trKey('Garantie incluse') },
  { id: 'two_keys', label: trKey('Double des clés') },
] as const
export type TrustPoint = (typeof TRUST_POINTS)[number]['id']

export const LIMITS = { make: 40, model: 40, engine: 60, highlights: 200, flaws: 400, adText: 4000, postText: 2200, publicPhone: 25, publicAddress: 160 } as const
export const MAX_PRICE = 9_999_999
export const MAX_MILEAGE = 2_000_000

export interface CarName { make: string | null; model: string | null; year: number | null; name?: string }
export const carTitle = (car: CarName) => [car.make, car.model].filter(Boolean).join(' ') || car.name || ''

export const formatPrice = (price: number, tr: Pick<Tr, 'intl'>) =>
  new Intl.NumberFormat(tr.intl, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(price)
export const formatMileage = (km: number, tr: Pick<Tr, 'intl'>) => `${new Intl.NumberFormat(tr.intl, { useGrouping: 'always' } as Intl.NumberFormatOptions).format(km)} km`

/** One line of text, or several when `lines`: control characters out, spaces gathered. */
function text(raw: unknown, max: number, lines = false): string | null {
  if (typeof raw !== 'string') return null
  const clean = lines ? raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return clean ? clean.slice(0, max) : null
}

/** A whole number typed with its separators or unit: « 12 990 € », « 42.000 km ». Null when empty. */
export function wholeNumber(raw: unknown): number | null | undefined {
  if (raw === null || raw === '') return null
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : undefined
  if (typeof raw !== 'string') return undefined
  // « 12990,00 »: cents are dropped, thousands separators are not.
  const digits = raw.replace(/[,.]\d{1,2}(?=\D*$)/, '').replace(/\D/g, '')
  return digits ? Number(digits) : raw.trim() ? undefined : null
}

export interface VehiclePatch {
  make?: string; model?: string; year?: number
  engine?: string | null; mileage?: number | null; price?: number | null
  highlights?: string | null; flaws?: string | null; adText?: string | null; postText?: string | null
  trustPoints?: TrustPoint[]; status?: Status
}

/** The fields of a sheet found in a request, cleaned; a message (French) for the first wrong one. */
export function readVehiclePatch(body: unknown): { patch: VehiclePatch } | { error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const patch: VehiclePatch = {}
  if ('make' in b || 'model' in b) {
    const make = text(b.make, LIMITS.make)
    const model = text(b.model, LIMITS.model)
    if (!make || !model) return { error: trKey('Indiquez la marque et le modèle.') }
    Object.assign(patch, { make, model })
  }
  if ('year' in b) {
    const year = Number(b.year)
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1) return { error: trKey('Indiquez l’année de la voiture.') }
    patch.year = year
  }
  if ('price' in b) {
    const price = wholeNumber(b.price)
    if (price === undefined || (price !== null && price > MAX_PRICE)) return { error: trKey('Le prix n’est pas valide.') }
    patch.price = price
  }
  if ('mileage' in b) {
    const mileage = wholeNumber(b.mileage)
    if (mileage === undefined || (mileage !== null && mileage > MAX_MILEAGE)) return { error: trKey('Le kilométrage n’est pas valide.') }
    patch.mileage = mileage
  }
  if ('engine' in b) patch.engine = text(b.engine, LIMITS.engine)
  for (const key of ['highlights', 'flaws', 'adText', 'postText'] as const) if (key in b) patch[key] = text(b[key], LIMITS[key], key !== 'highlights')
  if ('trustPoints' in b) {
    if (!Array.isArray(b.trustPoints)) return { error: trKey('Demande invalide. Rechargez la page.') }
    const asked = b.trustPoints
    patch.trustPoints = TRUST_POINTS.map(t => t.id).filter(id => asked.includes(id))
  }
  if ('status' in b) {
    if (!isStatus(b.status)) return { error: trKey('Demande invalide. Rechargez la page.') }
    patch.status = b.status
  }
  return { patch }
}

/**
 * The price to cross out after a change: the one buyers saw just before. Only once the car is on sale:
 * a slip corrected while filling in the sheet is not a price cut.
 */
export function previousPriceAfter(current: { price: number | null; previousPrice: number | null; onSale: boolean }, next: number | null): number | null {
  if (next === null) return null
  if (next === current.price) return current.previousPrice
  return current.onSale && current.price !== null && next < current.price ? current.price : null
}

/** The end of a buyer's page address: readable, and impossible to guess from another car's. */
export function newSlug(car: CarName, random: string): string {
  const words = [car.make, car.model, car.year].filter(Boolean).join(' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50)
  return `${words || 'voiture'}-${random}`
}

/** WhatsApp only takes a number with its country's prefix. */
export const whatsappNumber = (phone: string | null) => (phone?.startsWith('+') ? phone.slice(1) : null)

/** The language of a car's page: the dealer's when it was put online, like the texts on it. */
export const pageLocale = (metadata: unknown): Locale => parseLocale((metadata as { locale?: string } | null)?.locale) ?? 'fr'
