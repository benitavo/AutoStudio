import { routing, type Locale } from './routing-config'

// The language of the pages whose URL doesn't say (sign-in, /app, API routes): the visitor's
// choice, kept in a cookie (the language menu, or the last edition of the site visited), then
// their country, then French. Marketing URLs always speak for themselves and are never redirected.

export const LOCALE_COOKIE = 'NEXT_LOCALE'
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** Set by Vercel on every request; absent on a developer's machine. */
export const COUNTRY_HEADER = 'x-vercel-ip-country'
export const REGION_HEADER = 'x-vercel-ip-country-region'

const FRENCH = new Set(['FR', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PM', 'BL', 'MF', 'WF', 'PF', 'NC', 'TF', 'BE', 'CH', 'LU', 'MC', 'MA', 'DZ', 'TN', 'SN', 'CI', 'CM', 'ML', 'BF', 'NE', 'TD', 'GA', 'CG', 'CD', 'BJ', 'TG', 'GN', 'MG', 'DJ', 'KM', 'CF', 'BI', 'HT'])
const SPANISH = new Set(['ES', 'AD', 'MX', 'GT', 'HN', 'SV', 'NI', 'CR', 'PA', 'CU', 'DO', 'CO', 'VE', 'EC', 'PE', 'BO', 'CL', 'AR', 'UY', 'PY', 'GQ', 'PR'])
const PORTUGUESE = new Set(['PT', 'BR', 'AO', 'MZ', 'CV', 'GW', 'ST', 'TL', 'MO'])
const GERMAN = new Set(['DE', 'AT', 'LI'])
const ITALIAN = new Set(['IT', 'SM', 'VA'])

export function parseLocale(value: string | null | undefined): Locale | null {
  return (routing.locales as readonly string[]).includes(value ?? '') ? (value as Locale) : null
}

export function localeFromCountry(country: string | null | undefined, region?: string | null): Locale {
  // No country is a developer's machine: French, the site's original language.
  if (!country) return 'fr'
  const code = country.toUpperCase()
  if (code === 'CA') return region?.toUpperCase() === 'QC' ? 'fr' : 'en'
  if (FRENCH.has(code)) return 'fr'
  if (SPANISH.has(code)) return 'es'
  if (PORTUGUESE.has(code)) return 'pt'
  if (GERMAN.has(code)) return 'de'
  return ITALIAN.has(code) ? 'it' : 'en'
}
