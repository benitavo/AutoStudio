import type { Metadata } from 'next'
import { SITE_URL } from './site-config'
import { localizedPath, routing, type Locale } from '@/i18n/routing-config'

// hreflang for the blog and the guides, whose articles exist in some languages only: an article
// names the versions it has (x-default: the French one, else the English one), an index names all
// six, since every language has its own.

/** Absolute URL of a path in a language. */
export function absoluteUrl(path: string, locale: Locale): string {
  const p = localizedPath(path, locale)
  return `${SITE_URL}${p === '/' ? '' : p}`
}

/** canonical + hreflang of a page given its versions: language → path without prefix. */
export function alternatesFor(locale: Locale, paths: Partial<Record<Locale, string>>): NonNullable<Metadata['alternates']> {
  const languages: Record<string, string> = {}
  for (const l of routing.locales) if (paths[l]) languages[l] = absoluteUrl(paths[l]!, l)
  const fallback = paths.fr ? 'fr' : paths.en ? 'en' : locale
  const canonical = absoluteUrl(paths[locale]!, locale)
  // A page alone in its language needs no hreflang.
  if (Object.keys(languages).length < 2) return { canonical }
  return { canonical, languages: { ...languages, 'x-default': absoluteUrl(paths[fallback]!, fallback) } }
}

/** The same section page (an index) in every language. */
export function sectionAlternates(path: string, locale: Locale) {
  return alternatesFor(locale, Object.fromEntries(routing.locales.map(l => [l, path])))
}

/** A page of the German edition (GERMAN_PATHS): French and German, at the same path. */
export function editionAlternates(path: string, locale: Locale) {
  return alternatesFor(locale, { fr: path, de: path })
}

/** Open Graph's locale tag. */
export const OG_LOCALE: Record<Locale, string> = { fr: 'fr_FR', en: 'en_GB', es: 'es_ES', pt: 'pt_PT', it: 'it_IT', de: 'de_DE' }

/** The [locale] param, checked. */
export function asLocale(value: string): Locale {
  return (routing.locales as readonly string[]).includes(value) ? (value as Locale) : 'fr'
}
