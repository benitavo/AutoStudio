import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound, permanentRedirect } from 'next/navigation'
import { getPublishedGuide, getPublishedGuides, guidePath, guideTranslations, relatedGuides, unpublishLinks, SITE_URL, type GuideArticle } from '@/lib/guides'
import { ArticleBody } from '@/components/blog/ArticleBody'
import { ArticleCard, ArticleHeader, formatDate } from '@/components/site/Article'
import { CtaBand } from '@/components/site/CtaBand'
import { getTr } from '@/i18n/tr.server'
import { absoluteUrl, alternatesFor, asLocale, OG_LOCALE } from '@/lib/content-seo'

// One photo guide, in its language. Guides not published yet are not served (404); the page is
// regenerated every hour, so a guide goes live on its date without a deploy.
export const revalidate = 3600
export const dynamicParams = true

type Params = Promise<{ locale: string; slug: string }>

export function generateStaticParams({ params }: { params: { locale: string } }) {
  return getPublishedGuides(asLocale(params.locale)).map(g => ({ slug: g.frontmatter.slug }))
}

function alternatesOf(guide: GuideArticle) {
  const versions = guideTranslations(guide)
  return alternatesFor(guide.frontmatter.lang, Object.fromEntries(Object.entries(versions).map(([l, g]) => [l, `/guides/${g!.frontmatter.slug}`])))
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params
  const guide = getPublishedGuide(slug, asLocale(locale))
  if (!guide) return {}
  const { meta_title, description, image, image_alt, date, lang } = guide.frontmatter
  const alternates = alternatesOf(guide)
  return {
    title: { absolute: meta_title },
    description,
    alternates,
    openGraph: { type: 'article', title: meta_title, description, url: alternates.canonical as string, locale: OG_LOCALE[lang], publishedTime: date, images: [{ url: image, alt: image_alt }] },
    twitter: { card: 'summary_large_image', title: meta_title, description, images: [image] },
  }
}

export default async function GuidePage({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  const guide = getPublishedGuide(slug, locale)
  if (!guide) {
    // A French guide asked for under another language (an old link): the French page.
    if (locale !== 'fr' && getPublishedGuide(slug, 'fr')) permanentRedirect(`/guides/${slug}`)
    notFound()
  }
  const tr = await getTr(locale)
  const { title, description, categorie, date, temps_lecture, auteur, image, image_alt, image_legende } = guide.frontmatter
  const url = `${SITE_URL}${guidePath(guide)}`
  // Links to guides scheduled later read as plain text until their date.
  const segments = guide.segments.map(s => ('html' in s ? { ...s, html: unpublishLinks(s.html, locale) } : s))
  const related = relatedGuides(guide)

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    inLanguage: tr.intl,
    datePublished: date,
    dateModified: date,
    author: { '@type': 'Person', name: auteur },
    publisher: { '@type': 'Organization', name: 'AutoStudio', url: SITE_URL },
    image: `${SITE_URL}${image}`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  }
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: tr('Accueil'), item: absoluteUrl('/', locale) },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: absoluteUrl('/guides', locale) },
      { '@type': 'ListItem', position: 3, name: title, item: url },
    ],
  }
  const faqLd = guide.faqItems.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: guide.faqItems.map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answerText } })),
  } : null

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}

      <article lang={locale} className="page-container max-w-3xl pb-20 pt-8">
        <ArticleHeader
          breadcrumbLabel={tr("Fil d'Ariane")}
          breadcrumbs={[{ href: '/', label: tr('Accueil') }, { href: '/guides', label: tr('Guides photo') }, { label: tr(categorie) }]}
          category={tr(categorie)}
          title={title}
          description={description}
          meta={<>{auteur}, <time dateTime={date}>{formatDate(date, tr.intl)}</time>. {tr('{0} min de lecture', [temps_lecture])}.</>}
          image={{ src: image, alt: image_alt, caption: image_legende }}
        />
        <div className="mt-10">
          <ArticleBody segments={segments} />
        </div>
      </article>

      {related.length > 0 && (
        <aside aria-labelledby="guides-lies" className="border-t border-as-line bg-as-surface py-16">
          <div className="page-container">
            <h2 id="guides-lies" className="font-display text-[1.875rem] font-extrabold text-ink">{tr('À lire aussi')}</h2>
            <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-3">
              {related.map(g => (
                <li key={g.frontmatter.slug}>
                  <ArticleCard
                    href={`/guides/${g.frontmatter.slug}`}
                    title={g.frontmatter.title}
                    description={g.frontmatter.description}
                    meta={tr('{0} min de lecture', [g.frontmatter.temps_lecture])}
                    image={<Image src={g.frontmatter.image} alt={g.frontmatter.image_alt} fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover" />}
                  />
                </li>
              ))}
            </ul>
          </div>
        </aside>
      )}

      <CtaBand body={tr('Essayez sur vos propres photos : premiers rendus offerts, sans carte bancaire.')} location="guide_article" />
    </>
  )
}
