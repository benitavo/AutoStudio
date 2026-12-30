import type { MetadataRoute } from 'next'
import { getPublicTestimonials } from '@/lib/reviews'
import { getAllArticles, articlePath, articleTranslations, SITE_URL } from '@/lib/blog'
import { getGuide } from '@/lib/guide'
import { getPublishedGuides, guidePath, guideTranslations } from '@/lib/guides'
import { localeAlternates } from '@/lib/seo'
import { alternatesFor, sectionAlternates } from '@/lib/content-seo'
import { isTranslatedPath, routing, TRANSLATED_PATHS } from '@/i18n/routing-config'

// Rebuilt every hour: the reviews' page is listed once a first review is published.
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hasReviews = (await getPublicTestimonials()).length > 0
  const translated = TRANSLATED_PATHS.filter((p) => p !== '/reviews' || hasReviews)
  const articles = routing.locales.flatMap((l) => getAllArticles(l))
  const guide = getGuide()
  const guides = routing.locales.flatMap((l) => getPublishedGuides(l))
  // hreflang of a page from its alternates (absent when it exists in one language only).
  const languagesOf = (a: { languages?: unknown }) => (a.languages ? { languages: a.languages as Record<string, string> } : {})

  const marketingPages: { path: string; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']; priority: number }[] = [
    { path: '/pricing', changeFrequency: 'weekly', priority: 0.9 },
    ...(hasReviews ? [{ path: '/reviews', changeFrequency: 'weekly' as const, priority: 0.7 }] : []),
    { path: '/features', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/contact', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/book-a-demo', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/help', changeFrequency: 'monthly', priority: 0.4 },
    { path: '/changelog', changeFrequency: 'weekly', priority: 0.3 },
    { path: '/legal/terms', changeFrequency: 'yearly', priority: 0.2 },
    { path: '/legal/privacy', changeFrequency: 'yearly', priority: 0.2 },
    { path: '/legal/cookies', changeFrequency: 'yearly', priority: 0.2 },
    { path: '/legal/mentions', changeFrequency: 'yearly', priority: 0.2 },
    { path: '/legal/dpa', changeFrequency: 'yearly', priority: 0.2 },
    { path: '/legal/sla', changeFrequency: 'yearly', priority: 0.2 },
  ]

  return [
    { url: SITE_URL, changeFrequency: 'weekly', priority: 1, alternates: { languages: localeAlternates('/', 'fr').languages } },
    // The pages that exist in every language.
    ...routing.locales.filter((l) => l !== routing.defaultLocale).flatMap((l) =>
      translated.map((path) => ({
        url: localeAlternates(path, l).canonical,
        changeFrequency: 'weekly' as const,
        priority: path === '/' ? 0.9 : 0.7,
        alternates: { languages: localeAlternates(path, l).languages },
      })),
    ),
    // The contact page and the legal ones also exist in German.
    ...marketingPages.filter((p) => isTranslatedPath(p.path, 'de') && !TRANSLATED_PATHS.includes(p.path)).map((p) => {
      const alt = alternatesFor('de', { fr: p.path, de: p.path })
      return { url: alt.canonical as string, changeFrequency: p.changeFrequency, priority: p.priority, alternates: languagesOf(alt) }
    }),
    // The blog's and the guides' index, in every language.
    ...routing.locales.flatMap((l) => ['/blog', '/guides'].map((path) => {
      const alt = sectionAlternates(path, l)
      return { url: alt.canonical as string, changeFrequency: 'weekly' as const, priority: 0.8, alternates: languagesOf(alt) }
    })),
    // The user guide, in French and German (content/guide/de).
    ...(['fr', 'de'] as const).map((l) => {
      const alt = alternatesFor(l, { fr: guide.frontmatter.canonical, de: guide.frontmatter.canonical })
      return { url: alt.canonical as string, lastModified: getGuide(l).frontmatter.updated, changeFrequency: 'monthly' as const, priority: 0.8, alternates: languagesOf(alt) }
    }),
    ...marketingPages.map((page) => ({
      url: `${SITE_URL}${page.path}`,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
      alternates: TRANSLATED_PATHS.includes(page.path)
        ? languagesOf(localeAlternates(page.path, 'fr'))
        : isTranslatedPath(page.path, 'de') ? languagesOf(alternatesFor('fr', { fr: page.path, de: page.path })) : undefined,
    })),
    ...articles.map((article) => ({
      url: `${SITE_URL}${articlePath(article)}`,
      lastModified: article.frontmatter.updated,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
      alternates: languagesOf(alternatesFor(article.frontmatter.lang, Object.fromEntries(Object.entries(articleTranslations(article)).map(([l, a]) => [l, `/blog/${a!.frontmatter.slug}`])))),
    })),
    ...guides.map((g) => ({
      url: `${SITE_URL}${guidePath(g)}`,
      alternates: languagesOf(alternatesFor(g.frontmatter.lang, Object.fromEntries(Object.entries(guideTranslations(g)).map(([l, t]) => [l, `/guides/${t!.frontmatter.slug}`])))),
      lastModified: g.frontmatter.date,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ]
}
