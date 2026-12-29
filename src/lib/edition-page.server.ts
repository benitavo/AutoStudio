import type { Metadata } from 'next'
import { getTr } from '@/i18n/tr.server'
import type { Tr } from '@/i18n/tr-core'
import { asLocale, editionAlternates, OG_LOCALE } from '@/lib/content-seo'

// The inner pages written in French, and in German for the German edition (GERMAN_PATHS): their
// texts are French keys translated by tr(), their URLs exist in the two languages only.

export type EditionParams = Promise<{ locale: string }>

/** The page's tr(), in its language. */
export async function editionTr(params: EditionParams): Promise<Tr> {
  return getTr(asLocale((await params).locale))
}

/**
 * Title and description (French keys, marked with trKey where they are written) in the page's
 * language, the canonical URL and the hreflang between French and German.
 */
export async function editionMetadata(
  params: EditionParams,
  path: string,
  page: { title: string; description: string; images?: { url: string; alt?: string }[]; noindex?: boolean },
): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  const tr = await getTr(locale)
  const alternates = editionAlternates(path, locale)
  const title = tr(page.title)
  const description = tr(page.description)
  return {
    title,
    description,
    alternates,
    ...(page.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: `${title} | VirtuAuto`,
      description,
      url: alternates.canonical as string,
      type: 'website',
      locale: OG_LOCALE[locale],
      ...(page.images ? { images: page.images.map(i => ({ url: i.url, ...(i.alt ? { alt: tr(i.alt) } : {}) })) } : {}),
    },
  }
}
