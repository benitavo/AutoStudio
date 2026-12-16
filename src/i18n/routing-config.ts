import { defineRouting } from 'next-intl/routing'

// French at the root, the other languages under their prefix (/en, /es, /pt, /it). Translated:
// the home page, the pricing, sign-up and sign-in, the app. The articles, guides and legal pages
// are written in French only: their prefixed URLs redirect to the French page (middleware.ts).
// /de existed once, untranslated, and redirects for good (RETIRED_LOCALES there).
export const routing = defineRouting({
  locales: ['fr', 'en', 'es', 'pt', 'it'],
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

export const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English', es: 'Español', pt: 'Português', it: 'Italiano' }

/** The marketing pages that exist in every language. */
export const TRANSLATED_PATHS: readonly string[] = ['/', '/pricing']

/** '/es/pricing' → ['es', '/pricing'], '/pricing' → ['fr', '/pricing']. */
export function splitLocale(pathname: string): [Locale, string] {
  const m = pathname.match(/^\/(en|es|pt|it)(?=\/|$)/)
  return m ? [m[1] as Locale, pathname.slice(m[0].length) || '/'] : ['fr', pathname]
}

export function localizedPath(path: string, locale: Locale): string {
  return locale === 'fr' ? path : `/${locale}${path === '/' ? '' : path}`
}
