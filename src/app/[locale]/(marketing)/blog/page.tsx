import type { Metadata } from 'next'
import { getAllArticles } from '@/lib/blog'
import { BlogImage } from '@/components/blog/BlogImage'
import { PageIntro } from '@/components/site/PageIntro'
import { ArticleCard, Breadcrumbs } from '@/components/site/Article'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { asLocale, OG_LOCALE, sectionAlternates } from '@/lib/content-seo'

// The blog's index, in each language: that language's own articles (content/blog/<locale>).

const DESCRIPTION = trKey("Conseils terrain pour concessions : vendre plus vite, se conformer à l'AI Act sur les mentions IA, et publier de meilleures annonces.")

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  const tr = await getTr(locale)
  const alternates = sectionAlternates('/blog', locale)
  return {
    title: 'Blog',
    description: tr(DESCRIPTION),
    alternates,
    openGraph: { title: 'Blog | AutoStudio', description: tr(DESCRIPTION), url: alternates.canonical as string, type: 'website', locale: OG_LOCALE[locale] },
  }
}

export default async function BlogIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await params).locale)
  const tr = await getTr(locale)
  const articles = getAllArticles(locale)
  // Featured articles first, then the rest, newest first as getAllArticles returns them.
  const ordered = [...articles.filter(a => a.frontmatter.featured), ...articles.filter(a => !a.frontmatter.featured)]

  return (
    <>
      <div className="page-container pt-8">
        <Breadcrumbs label={tr("Fil d'Ariane")} items={[{ href: '/', label: tr('Accueil') }, { label: 'Blog' }]} />
      </div>
      <PageIntro
        title={tr('Le métier de vendeur de voitures, pas le gadget IA.')}
        lead={tr("Vendre plus vite, rester conforme sur les mentions IA, publier de meilleures annonces : des articles écrits pour les professionnels de l'automobile.")}
      />
      <div className="page-container pb-20 sm:pb-24">
        <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {ordered.map(article => {
            const { title, description, slug, category, readingTime, image, imageAlt } = article.frontmatter
            return (
              <li key={slug}>
                <ArticleCard
                  headingLevel="h2"
                  href={`/blog/${slug}`}
                  title={title}
                  description={description}
                  meta={`${category}. ${tr('{0} min de lecture.', [readingTime])}`}
                  image={<BlogImage src={image} alt={imageAlt} title={title} />}
                />
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
