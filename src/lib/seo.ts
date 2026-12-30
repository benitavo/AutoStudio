import type { Metadata } from 'next'
import { CONTACT_EMAIL, SITE_URL } from './site-config'
import { OG_LOCALE } from './content-seo'
import { trKey, type Tr } from '@/i18n/tr-core'
import { localizedPath, routing, type Locale } from '@/i18n/routing-config'

/** The canonical URL and the hreflang of a page that exists in every language. */
export function localeAlternates(path: string, locale: Locale) {
  const url = (l: Locale) => `${SITE_URL}${localizedPath(path, l) === '/' ? '' : localizedPath(path, l)}`
  return {
    canonical: url(locale),
    languages: { ...Object.fromEntries(routing.locales.map(l => [l, url(l)])), 'x-default': url('fr') },
  }
}

const OG_ALT = trKey('Une compacte rouge placée par VirtuAuto dans un showroom du soir, avec le logo VirtuAuto')

/**
 * What a shared link shows (Open Graph and the large Twitter card, which reads the same title,
 * description and picture). A page's openGraph replaces its layout's as a whole, picture included:
 * every page goes through here so that none is shared without a picture.
 */
export function socialMeta(
  tr: Tr,
  page: { title?: string; description?: string; url?: string; images?: { url: string; alt?: string }[] },
): Pick<Metadata, 'openGraph' | 'twitter'> {
  return {
    openGraph: {
      ...page,
      type: 'website',
      siteName: 'VirtuAuto',
      locale: OG_LOCALE[tr.locale],
      images: page.images ?? [{ url: '/og/virtuauto.jpg', width: 1200, height: 630, alt: tr(OG_ALT) }],
    },
    twitter: { card: 'summary_large_image' },
  }
}

/** The props of a JSON-LD script. `<` is escaped so that no text can close the script tag. */
export function jsonLd(data: object) {
  return { type: 'application/ld+json', dangerouslySetInnerHTML: { __html: JSON.stringify(data).replace(/</g, '\\u003c') } }
}

/** Who publishes the site, for the home page and as the publisher of the articles. */
export const ORGANIZATION = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'VirtuAuto',
  url: SITE_URL,
  logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon.png`, width: 512, height: 512 },
  email: CONTACT_EMAIL,
}
