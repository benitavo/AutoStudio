import { defineRouting } from 'next-intl/routing'

// French at the root, the other languages under their prefix (/en, /es, /pt, /it, /de). Translated:
// the home page, the pricing, sign-up and sign-in, the app, the blog and the photo guides (each
// language has its own articles, content/blog/<locale> and content/guides/<locale>). The legal
// pages and the other inner pages are written in French only, and their prefixed URLs redirect to
// the French page (middleware.ts), except in German, which has the whole site (GERMAN_PATHS).
// /de existed once, untranslated, and redirected for good until 2026-12-28, when it was written.
export const routing = defineRouting({
  locales: ['fr', 'en', 'es', 'pt', 'it', 'de'],
  defaultLocale: 'fr',
  localePrefix: 'as-needed',
  // An unprefixed URL is French for everyone, whatever the browser's language: redirecting a
  // canonical URL gets it dropped from search results.
  localeDetection: false,
  // The cookie is written by middleware.ts and the language menu (detect.ts).
  localeCookie: false,
  // hreflang is declared by the translated pages themselves (src/lib/seo.ts): next-intl's Link
  // header would announce translations of pages that only exist in French.
  alternateLinks: false,
})

export type Locale = (typeof routing.locales)[number]

export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English', es: 'Español', pt: 'Português', it: 'Italiano', de: 'Deutsch' }

/** The marketing pages that exist in every language. */
export const TRANSLATED_PATHS: readonly string[] = ['/', '/pricing', '/reviews']

/**
 * The sections written in every language: their index exists everywhere, their articles are each
 * language's own (an article missing from a language sends to the French one, see the pages).
 */
export const TRANSLATED_SECTIONS: readonly string[] = ['/blog', '/guides']

/**
 * The pages written in French only for the other languages, that the German edition has too (each
 * path with what lies under it). Their own texts are required in German only
 * (scripts/check-translations.ts).
 */
export const GERMAN_PATHS: readonly string[] = ['/features', '/about', '/contact', '/help', '/book-a-demo', '/changelog', '/guide', '/legal', '/unsubscribe']

/** Pages written in French and German only. */
const inGermanToo = (path: string) => GERMAN_PATHS.some(p => path === p || path.startsWith(`${p}/`))

/** Whether a page that exists in French only elsewhere exists in this language too. */
export function isEditionPath(path: string, locale: Locale): boolean {
  return locale === 'de' && inGermanToo(path)
}

/** Whether a page (path without the language prefix) is served in this language, French aside. */
export function isTranslatedPath(path: string, locale: Locale): boolean {
  if (inGermanToo(path)) return locale === 'de'
  return TRANSLATED_PATHS.includes(path) || TRANSLATED_SECTIONS.some(s => path === s || path.startsWith(`${s}/`))
}

/** '/es/pricing' → ['es', '/pricing'], '/pricing' → ['fr', '/pricing']. */
export function splitLocale(pathname: string): [Locale, string] {
  const m = pathname.match(/^\/(en|es|pt|it|de)(?=\/|$)/)
  return m ? [m[1] as Locale, pathname.slice(m[0].length) || '/'] : ['fr', pathname]
}

/** The contact page or a legal one, in this language if it is written in it, else in French. */
export function writtenPath(path: string, locale: Locale): string {
  return isTranslatedPath(path, locale) ? localizedPath(path, locale) : path
}

export function localizedPath(path: string, locale: Locale): string {
  return locale === 'fr' ? path : `/${locale}${path === '/' ? '' : path}`
}
