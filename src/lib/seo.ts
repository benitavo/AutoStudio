import { SITE_URL } from './site-config'
import { localizedPath, routing, type Locale } from '@/i18n/routing'

/** The canonical URL and the hreflang of a page that exists in every language. */
export function localeAlternates(path: string, locale: Locale) {
  const url = (l: Locale) => `${SITE_URL}${localizedPath(path, l) === '/' ? '' : localizedPath(path, l)}`
  return {
    canonical: url(locale),
    languages: { ...Object.fromEntries(routing.locales.map(l => [l, url(l)])), 'x-default': url('fr') },
  }
}
