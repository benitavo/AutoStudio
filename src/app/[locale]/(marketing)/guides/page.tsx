import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import Image from 'next/image'
import { getPublishedGuides, GUIDE_CATEGORIES } from '@/lib/guides'
import { PageIntro } from '@/components/site/PageIntro'
import { ArticleCard, Breadcrumbs } from '@/components/site/Article'
import { CtaBand } from '@/components/site/CtaBand'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { absoluteUrl, asLocale, sectionAlternates } from '@/lib/content-seo'
import { jsonLd, socialMeta } from '@/lib/seo'

// The guides' index, in each language: that language's published guides by category. Rebuilt
// every hour so a guide whose date comes appears without a deploy.
export const revalidate = 3600

const TITLE = trKey('Guides photo pour vendeurs de voitures')
const DESCRIPTION = trKey("Photographier, préparer et présenter un véhicule d'occasion : des guides pratiques pour concessions et vendeurs, de la prise de vue à l'annonce.")

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  const tr = await getTr(locale)
  const alternates = sectionAlternates('/guides', locale)
  return {
    title: { absolute: `${tr(TITLE)} | VirtuAuto` },
    description: tr(DESCRIPTION),
    alternates,
    ...socialMeta(tr, { title: tr(TITLE), description: tr(DESCRIPTION), url: alternates.canonical as string }),
  }
}

export default async function GuidesIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = asLocale((await params).locale)
  setRequestLocale(locale)
  const tr = await getTr(locale)
  const guides = getPublishedGuides(locale)
  const byCategory = GUIDE_CATEGORIES.map(c => ({ category: c, label: tr(c), guides: guides.filter(g => g.frontmatter.categorie === c) })).filter(s => s.guides.length > 0)
  const itemListLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: tr(TITLE),
    itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: absoluteUrl(`/guides/${g.frontmatter.slug}`, locale), name: g.frontmatter.title })),
  }

  return (
    <>
      <script {...jsonLd(itemListLd)} />
      <div className="page-container pt-8">
        <Breadcrumbs label={tr("Fil d'Ariane")} items={[{ href: '/', label: tr('Accueil') }, { label: tr('Guides photo') }]} />
      </div>
      <PageIntro title={tr(TITLE)} lead={tr(DESCRIPTION)}>
        {byCategory.length > 1 && (
          <nav aria-label={tr('Catégories')} className="mt-8 flex flex-wrap gap-2">
            {byCategory.map(s => (
              <a key={s.category} href={`#cat-${slugify(s.category)}`} className="rounded-img border border-as-line px-3.5 py-2 text-sm font-medium text-as-ink hover:border-ink hover:text-ink">
                {s.label}
              </a>
            ))}
          </nav>
        )}
      </PageIntro>

      <div className="page-container flex flex-col gap-16 pb-20 sm:pb-24">
        {byCategory.map(section => (
          <section key={section.category} aria-labelledby={`cat-${slugify(section.category)}`}>
            <h2 id={`cat-${slugify(section.category)}`} className="font-display border-b border-as-line pb-3 text-[1.875rem] font-extrabold text-ink">
              {section.label}
            </h2>
            <ul className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {section.guides.map(g => (
                <li key={g.frontmatter.slug}>
                  <ArticleCard
                    href={`/guides/${g.frontmatter.slug}`}
                    title={g.frontmatter.title}
                    description={g.frontmatter.description}
                    meta={tr('{0} min de lecture', [g.frontmatter.temps_lecture])}
                    image={<Image src={g.frontmatter.image} alt={g.frontmatter.image_alt} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <CtaBand
        title={tr('Votre voiture ne change pas. Son décor, si.')}
        body={tr("Importez une photo prise au téléphone et recevez un rendu de showroom en moins d'une minute. Premiers rendus offerts, sans carte bancaire.")}
        location="guides_index"
      />
    </>
  )
}

function slugify(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}
