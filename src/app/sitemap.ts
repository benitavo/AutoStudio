import type { MetadataRoute } from 'next'
import { getAllArticles, SITE_URL } from '@/lib/blog'
import { getGuide } from '@/lib/guide'
import { getPublishedGuides } from '@/lib/guides'
import { localeAlternates } from '@/lib/seo'
import { routing, TRANSLATED_PATHS } from '@/i18n/routing-config'

export default function sitemap(): MetadataRoute.Sitemap {
  const articles = getAllArticles()
  const guide = getGuide()
  const guides = getPublishedGuides()

  const marketingPages: { path: string; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']; priority: number }[] = [
    { path: '/pricing', changeFrequency: 'weekly', priority: 0.9 },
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
    // The two pages that exist in every language.
    ...routing.locales.filter((l) => l !== routing.defaultLocale).flatMap((l) =>
      TRANSLATED_PATHS.map((path) => ({
        url: localeAlternates(path, l).canonical,
        changeFrequency: 'weekly' as const,
        priority: path === '/' ? 0.9 : 0.7,
        alternates: { languages: localeAlternates(path, l).languages },
      })),
    ),
    { url: `${SITE_URL}/blog`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/guides`, changeFrequency: 'weekly', priority: 0.8 },
    {
      url: `${SITE_URL}${guide.frontmatter.canonical}`,
      lastModified: guide.frontmatter.updated,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    ...marketingPages.map((page) => ({
      url: `${SITE_URL}${page.path}`,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
    })),
    ...articles.map((article) => ({
      url: `${SITE_URL}/blog/${article.frontmatter.slug}`,
      lastModified: article.frontmatter.updated,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    ...guides.map((g) => ({
      url: `${SITE_URL}/guides/${g.frontmatter.slug}`,
      lastModified: g.frontmatter.date,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ]
}
