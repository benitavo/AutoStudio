import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import { localeAlternates, socialMeta } from '@/lib/seo'
import { parseLocale } from '@/i18n/detect'
import { getTr } from '@/i18n/tr.server'
import { forReader, getPublicTestimonials, summarize } from '@/lib/reviews'
import { PageIntro } from '@/components/site/PageIntro'
import { CtaBand } from '@/components/site/CtaBand'
import { RatingLine, ReviewList } from '@/components/site/Testimonials'

// Every approved customer review, in every language. The page does not exist (404, out of the
// sitemap) while there is none; it appears within this window once an admin approves the first.
export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = parseLocale((await params).locale) ?? 'fr'
  const tr = await getTr(locale)
  const title = tr('Avis clients')
  const description = tr('Ce que les garages et concessions disent de VirtuAuto : leurs avis, laissés depuis leur compte client.')
  const alternates = localeAlternates('/reviews', locale)
  return { title, description, alternates, ...socialMeta(tr, { title: `${title} | VirtuAuto`, description, url: alternates.canonical as string }) }
}

export default async function ReviewsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale) ?? 'fr'
  setRequestLocale(locale)
  const reviews = await getPublicTestimonials()
  if (reviews.length === 0) notFound()
  const tr = await getTr(locale)
  const summary = summarize(reviews)
  return (
    <>
      <PageIntro title={tr('Ce que nos clients en disent.')} lead={tr('Des avis laissés par des garages et des concessions depuis leur compte VirtuAuto.')}>
        {summary && <p className="mt-6 text-lg font-semibold text-as-ink md:text-xl"><RatingLine summary={summary} /></p>}
      </PageIntro>
      <section aria-label={tr('Avis clients')} className="border-t border-as-line py-14 md:py-16">
        <div className="page-container">
          <ReviewList items={forReader(reviews, locale)} />
          <p className="mt-12 max-w-[46em] text-sm leading-relaxed text-as-muted">
            {tr('Seul un compte client peut laisser un avis. Nous relisons chaque avis avant de le publier, dans la langue et avec les mots du client. La note est la moyenne des avis publiés, un par client.')}
          </p>
        </div>
      </section>
      <CtaBand location="reviews" body={tr('Essayez sur une voiture de votre parc : les premiers rendus sont offerts, sans carte bancaire.')} />
    </>
  )
}
