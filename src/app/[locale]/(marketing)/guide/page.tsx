import type { Metadata } from 'next'
import { getGuide } from '@/lib/guide'
import { SITE_URL, htmlToPlainText } from '@/lib/markdown'
import { GuideTocSidebar, GuideTocMobile } from '@/components/guide/GuideToc'
import { GuideBody } from '@/components/guide/GuideBody'
import { ArticleHeader, formatDateFr } from '@/components/site/Article'

const HOWTO_SECTION_IDS = ['photographier', 'creer-projet', 'choisir-style', 'caracteristiques', 'generation']

export function generateMetadata(): Metadata {
  const { frontmatter } = getGuide()
  const url = `${SITE_URL}${frontmatter.canonical}`

  return {
    title: frontmatter.title,
    description: frontmatter.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title: frontmatter.title,
      description: frontmatter.ogDescription,
      url,
      images: [{ url: '/features/generation.webp', alt: 'Moitié photo d’origine sur un parking, moitié rendu VirtuAuto du même coupé en showroom' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: frontmatter.title,
      description: frontmatter.ogDescription,
    },
  }
}

export default function GuidePage() {
  const guide = getGuide()
  const { frontmatter, sections, faqItems } = guide
  const url = `${SITE_URL}${frontmatter.canonical}`

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Guide', item: url },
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
    name: 'Comment créer un rendu de véhicule avec VirtuAuto',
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
            breadcrumbs={[{ href: '/', label: 'Accueil' }, { label: "Guide d'utilisation" }]}
            title="De la photo de parc au rendu qui fait vendre."
            description={frontmatter.description}
            meta={<>Mis à jour le <time dateTime={frontmatter.updated}>{formatDateFr(frontmatter.updated)}</time>. {frontmatter.readingTime} min de lecture.</>}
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
