import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { getGuide } from '@/lib/guide'
import { htmlToPlainText } from '@/lib/markdown'
import { GuideTocSidebar, GuideTocMobile } from '@/components/guide/GuideToc'
import { GuideBody } from '@/components/guide/GuideBody'
import { ArticleHeader, formatDate } from '@/components/site/Article'
import { getTr } from '@/i18n/tr.server'
import { absoluteUrl, asLocale, editionAlternates, OG_LOCALE } from '@/lib/content-seo'

type Params = Promise<{ locale: string }>

const HOWTO_SECTION_IDS = ['photographier', 'creer-projet', 'choisir-style', 'caracteristiques', 'generation']

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  const tr = await getTr(locale)
  const { frontmatter } = getGuide(locale)
  const alternates = editionAlternates(frontmatter.canonical, locale)

  return {
    title: frontmatter.title,
    description: frontmatter.description,
    alternates,
    openGraph: {
      type: 'article',
      title: frontmatter.title,
      description: frontmatter.ogDescription,
      url: alternates.canonical as string,
      locale: OG_LOCALE[locale],
      images: [{ url: '/features/generation.webp', alt: tr('Moitié photo d’origine sur un parking, moitié rendu VirtuAuto du même coupé en showroom') }],
    },
    twitter: {
      card: 'summary_large_image',
      title: frontmatter.title,
      description: frontmatter.ogDescription,
    },
  }
}

export default async function GuidePage({ params }: { params: Params }) {
  const locale = asLocale((await params).locale)
  setRequestLocale(locale)
  const tr = await getTr(locale)
  const guide = getGuide(locale)
  const { frontmatter, sections, faqItems } = guide
  const url = absoluteUrl(frontmatter.canonical, locale)

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: tr('Accueil'), item: absoluteUrl('/', locale) },
      { '@type': 'ListItem', position: 2, name: tr("Guide d'utilisation"), item: url },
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

  const howToSteps = HOWTO_SECTION_IDS
    .map((id) => sections.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => {
      const text = s.segments
        .filter((seg): seg is { type: 'html'; html: string } => seg.type === 'html')
        .map((seg) => htmlToPlainText(seg.html))
        .join(' ')
      return { '@type': 'HowToStep', name: s.label, text, url: `${url}#${s.id}` }
    })

  const howToLd = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: tr('Comment créer un rendu de véhicule avec VirtuAuto'),
    description: frontmatter.description,
    step: howToSteps,
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(howToLd) }} />
      {faqPageLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageLd) }} />
      )}

      <div className="page-container pb-20 pt-8">
        <div className="max-w-3xl">
          <ArticleHeader
            breadcrumbs={[{ href: '/', label: tr('Accueil') }, { label: tr("Guide d'utilisation") }]}
            breadcrumbLabel={tr("Fil d'Ariane")}
            title={tr('De la photo de parc au rendu qui fait vendre.')}
            description={frontmatter.description}
            meta={<>{tr('Mis à jour le')} <time dateTime={frontmatter.updated}>{formatDate(frontmatter.updated, tr.intl)}</time>. {tr('{0} min de lecture.', [frontmatter.readingTime])}</>}
          />
        </div>

        <div className="mt-10">
          <GuideTocMobile toc={frontmatter.toc} />
        </div>

        <div className="flex items-start gap-12">
          <div className="min-w-0 max-w-3xl flex-1">
            <GuideBody guide={guide} />
          </div>
          <GuideTocSidebar toc={frontmatter.toc} />
        </div>
      </div>
    </>
  )
}
