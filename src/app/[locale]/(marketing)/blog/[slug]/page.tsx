import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { getAllArticles, getArticleBySlug, articlePath, articleTranslations, relatedArticles, SITE_URL } from '@/lib/blog'
import { jsonLd, ORGANIZATION } from '@/lib/seo'
import { BlogImage } from '@/components/blog/BlogImage'
import { ArticleBody } from '@/components/blog/ArticleBody'
import { ArticleHeader, formatDate, RelatedArticles } from '@/components/site/Article'
import { CtaBand } from '@/components/site/CtaBand'
import { getTr } from '@/i18n/tr.server'
import { absoluteUrl, alternatesFor, asLocale, OG_LOCALE } from '@/lib/content-seo'

type Params = Promise<{ locale: string; slug: string }>

export function generateStaticParams({ params }: { params: { locale: string } }) {
  return getAllArticles(asLocale(params.locale)).map((article) => ({ slug: article.frontmatter.slug }))
}

function alternatesOf(article: NonNullable<ReturnType<typeof getArticleBySlug>>) {
  const versions = articleTranslations(article)
  return alternatesFor(article.frontmatter.lang, Object.fromEntries(Object.entries(versions).map(([l, a]) => [l, `/blog/${a!.frontmatter.slug}`])))
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params
  const article = getArticleBySlug(slug, asLocale(locale))
  if (!article) return {}

  const { title, description, image, imageAlt, date, updated, lang } = article.frontmatter
  const metaTitle = article.frontmatter.meta_title ?? title
  const alternates = alternatesOf(article)

  return {
    // Without the brand: an article's title takes the whole width of a search result.
    title: { absolute: metaTitle },
    description,
    alternates,
    openGraph: {
      type: 'article',
      title,
      description,
      url: alternates.canonical as string,
      locale: OG_LOCALE[lang],
      publishedTime: date,
      modifiedTime: updated,
      images: [{ url: image, alt: imageAlt }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  }
}

export default async function BlogArticlePage({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  setRequestLocale(locale)
  const article = getArticleBySlug(slug, locale)
  if (!article) {
    // A French article asked for under another language (an old link): the French page.
    if (locale !== 'fr' && getArticleBySlug(slug, 'fr')) permanentRedirect(`/blog/${slug}`)
    notFound()
  }
  const tr = await getTr(locale)

  const { frontmatter, segments, faqItems } = article
  const { title, description, author, authorRole, date, updated, readingTime, image, imageAlt, category } = frontmatter
  const url = `${SITE_URL}${articlePath(article)}`

  const blogPostingLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: title,
    description,
    inLanguage: tr.intl,
    datePublished: date,
    dateModified: updated,
    author: { '@type': 'Person', name: author },
    publisher: ORGANIZATION,
    image: `${SITE_URL}${image}`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  }

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: tr('Accueil'), item: absoluteUrl('/', locale) },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: absoluteUrl('/blog', locale) },
      { '@type': 'ListItem', position: 3, name: title, item: url },
    ],
  }

  const faqPageLd = faqItems.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answerText },
    })),
  } : null

  return (
    <>
      <script {...jsonLd(blogPostingLd)} />
      <script {...jsonLd(breadcrumbLd)} />
      {faqPageLd && <script {...jsonLd(faqPageLd)} />}

      <article lang={locale} className="page-container max-w-3xl pb-20 pt-8">
        <ArticleHeader
          breadcrumbLabel={tr("Fil d'Ariane")}
          breadcrumbs={[{ href: '/', label: tr('Accueil') }, { href: '/blog', label: 'Blog' }, { label: title }]}
          category={category}
          title={title}
          description={description}
          meta={<>{author}, {authorRole}. <time dateTime={date}>{formatDate(date, tr.intl)}</time>. {tr('{0} min de lecture.', [readingTime])}</>}
        />
        <div className="relative mt-10 aspect-[16/9] overflow-hidden rounded-card bg-as-surface">
          <BlogImage src={image} alt={imageAlt} title={title} priority />
        </div>
        <div className="mt-10">
          <ArticleBody segments={segments} />
        </div>
      </article>

      <RelatedArticles
        title={tr('À lire aussi')}
        items={relatedArticles(getAllArticles(locale), article, a => a.frontmatter.category).map(({ frontmatter: a }) => ({
          href: `/blog/${a.slug}`,
          title: a.title,
          description: a.description,
          meta: tr('{0} min de lecture', [a.readingTime]),
          image: <BlogImage src={a.image} alt={a.imageAlt} title={a.title} />,
        }))}
      />

      <CtaBand body={tr('Essayez sur vos propres photos : premiers rendus offerts, sans carte bancaire.')} location="blog_article" />
    </>
  )
}
