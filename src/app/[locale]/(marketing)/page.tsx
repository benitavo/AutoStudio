import type { Metadata } from 'next'
import { setRequestLocale } from 'next-intl/server'
import { cn } from '@/lib/utils'
import { Link } from '@/i18n/routing'
import { jsonLd, localeAlternates, ORGANIZATION, socialMeta } from '@/lib/seo'
import { SITE_URL } from '@/lib/site-config'
import { parseLocale } from '@/i18n/detect'
import { getTr } from '@/i18n/tr.server'
import { getPublicPricing, euros } from '@/lib/public-pricing'
import { forReader, getPublicTestimonials, summarize } from '@/lib/reviews'
import { H2_HOME, SOFT, TEXT_LINK } from '@/components/croquis/styles'
import { PricingPlans } from '@/components/site/PricingPlans'
import { Faq } from '@/components/site/Faq'
import { Testimonials } from '@/components/site/Testimonials'
import { CustomerStories } from '@/components/site/CustomerStories'
import { CUSTOMER_STORIES } from '@/lib/customer-stories'
import { LandingViewedTracker } from './_components/LandingViewedTracker'
import { TrackedLink } from './_components/TrackedLink'
import { Hero } from './_home/Hero'
import { VideoGallery } from '@/components/site/VideoGallery'
import { Journey } from './_home/Journey'
import { VisibilitySells } from './_home/VisibilitySells'
import { TwoExamples } from './_home/TwoExamples'
import { BookDemo } from './_home/BookDemo'
import { GuidesTeaser } from './_home/GuidesTeaser'
import { FinalCall } from './_home/FinalCall'
import { homeFaq } from './_home/home-faq'
import { fr } from '@/lib/typo'

// The home as a dark showroom (30/12/2026), argued since 31/12/2026 around one idea: cars seen
// more sell more, and showing each one on the social networks takes minutes. A line and a film, the
// whole journey (a video on a phone, then the road of its four steps), why visibility sells (sourced
// figures), the example videos, a slot to book, two more
// cars edge to edge; then the paper for prices, questions, guides, and a last call where the photo of
// a car is dropped. Kept short on purpose. Prices and costs come from PricingConfig and AiFeature (never hardcoded):
// the page is static and refreshed within this window when an admin changes them. It exists in
// every language (/en, /es, /pt, /it, /de): its texts go through tr(), and the blocks about pages
// written in French only (the guides) or in French words (the reviews) show on the French one.
export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = parseLocale((await params).locale) ?? 'fr'
  const tr = await getTr(locale)
  const title = tr('Photos de voitures en showroom par IA pour garages | VirtuAuto')
  const description = tr('Plus vos voitures sont vues, plus elles se vendent : VirtuAuto les met en showroom et en fait des vidéos pour vos réseaux, en quelques minutes. Pour garages et concessions. Essai gratuit.')
  const alternates = localeAlternates('/', locale)
  return {
    title: { absolute: title },
    description,
    alternates,
    ...socialMeta(tr, { title, description, url: alternates.canonical }),
  }
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale) ?? 'fr'
  setRequestLocale(locale)
  const tr = await getTr(locale)
  const [pricing, testimonials] = await Promise.all([getPublicPricing(), getPublicTestimonials()])
  const { plans, packs, freeCredits, renderCost, retouchCost, presentationCost, presentationTextCost, videoNeedsPaidCredits } = pricing
  const cheapestPack = packs.reduce((a, b) => (b.price < a.price ? b : a), packs[0])
  const freeRenders = Math.floor(freeCredits / renderCost)

  return (
    <>
      <script {...jsonLd({
        '@context': 'https://schema.org',
        '@graph': [
          ORGANIZATION,
          { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: 'VirtuAuto', url: SITE_URL, inLanguage: tr.intl, publisher: { '@id': ORGANIZATION['@id'] } },
        ],
      })} />
      <LandingViewedTracker />
      <Hero withVideo={presentationCost != null} withVoice={presentationTextCost != null} freeRenders={freeRenders} summary={summarize(testimonials)} />
      <Journey withVideo={presentationCost != null} withVoice={presentationTextCost != null} />
      <VisibilitySells />
      {presentationCost != null && <VideoGallery />}
      <BookDemo />
      <TwoExamples />

      <section id="tarifs" aria-labelledby="tarifs-title" className={'py-14 md:py-16'}>
        <div className="page-container">
          <h2 id="tarifs-title" className={cn(H2_HOME, 'max-w-[12em] text-as-ink')}>{tr('Des prix affichés, sans engagement.')}</h2>
          <p className={cn('mt-4 max-w-[38em] text-base md:text-xl', SOFT)}>
            {tr('Commencez avec {0} rendus offerts à l’inscription. Passez à un abonnement quand vos annonces le demandent, résiliable à tout moment.', [freeRenders])}
          </p>
          <div className="mt-12">
            <PricingPlans plans={plans} renderCost={renderCost} location="home_pricing" />
          </div>
          <div className={cn('mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between', SOFT)}>
            <p>
              {fr(tr('Besoin ponctuel ? Des packs de crédits à partir de {0} ({1} crédits), sans abonnement. Paiement sécurisé par Stripe.', [euros(cheapestPack.price, tr.intl), cheapestPack.credits]))}
            </p>
            <TrackedLink href="/pricing" ctaId="home_pricing_details" label="Voir le détail des tarifs" location="home_pricing" className="btn btn-secondary shrink-0">
              {tr('Voir le détail des tarifs')}
            </TrackedLink>
          </div>
        </div>
      </section>

      {/* The named customers, in every language. Then the approved reviews, as their
          authors wrote them. Neither shows anything while it has nothing real to show. */}
      <CustomerStories items={CUSTOMER_STORIES} />
      <Testimonials items={forReader(testimonials, locale)} summary={summarize(testimonials)} />

      <section id="faq" aria-labelledby="faq-title" className={'py-14 md:py-16'}>
        <div className="page-container">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 id="faq-title" className={cn(H2_HOME, 'max-w-[12em] text-as-ink')}>{tr('Vos questions, avant d\'essayer.')}</h2>
            <p className={SOFT}>
              {fr(tr('Une autre question ?'))} <Link href="/contact" className={TEXT_LINK}>{tr('Écrivez-nous')}</Link>.
            </p>
          </div>
          <Faq items={homeFaq({ freeCredits, renderCost, retouchCost, presentationCost, presentationTextCost, videoNeedsPaidCredits }, tr)} columns={2} />
        </div>
      </section>

      <GuidesTeaser />
      <FinalCall freeRenders={freeRenders} />
    </>
  )
}
