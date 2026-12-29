import type { Metadata } from 'next'
import { setRequestLocale } from 'next-intl/server'
import { cn } from '@/lib/utils'
import { Link } from '@/i18n/routing'
import { localeAlternates } from '@/lib/seo'
import { parseLocale } from '@/i18n/detect'
import { getTr } from '@/i18n/tr.server'
import { getPublicPricing, euros } from '@/lib/public-pricing'
import { getPublicTestimonials } from '@/lib/reviews'
import { H2, RULE, SOFT, TEXT_LINK } from '@/components/croquis/styles'
import { PricingPlans } from '@/components/site/PricingPlans'
import { Faq } from '@/components/site/Faq'
import { Testimonials } from '@/components/site/Testimonials'
import { CustomerStories } from '@/components/site/CustomerStories'
import { CUSTOMER_STORIES } from '@/lib/customer-stories'
import { LandingViewedTracker } from './_components/LandingViewedTracker'
import { TrackedLink } from './_components/TrackedLink'
import { Hero } from './_home/Hero'
import { ThreeSteps } from './_home/ThreeSteps'
import { GuidedPhotos } from './_home/GuidedPhotos'
import { PresentationVideo } from './_home/PresentationVideo'
import { VideoGallery } from '@/components/site/VideoGallery'
import { AnnotatedRender } from './_home/AnnotatedRender'
import { TargetedRetouch } from './_home/TargetedRetouch'
import { TwoExamples } from './_home/TwoExamples'
import { OwnBackground } from './_home/OwnBackground'
import { BookDemo } from './_home/BookDemo'
import { GuidesTeaser } from './_home/GuidesTeaser'
import { FinalCall } from './_home/FinalCall'
import { homeFaq } from './_home/home-faq'
import { fr } from '@/lib/typo'

// The home on Florelis' "Croquis" model (14/12/2026): the ink hero where the photo of a car is
// dropped, three steps drawn with pen arrows, the guided shoot's fourteen views, one render annotated like a plan, the retouch, two
// more cars, the presentation video, the dealer's own showroom and the batch, then a slot to book, prices, questions, guides and a last
// call over a showroom. Prices and costs come from PricingConfig and AiFeature (never hardcoded):
// the page is static and refreshed within this window when an admin changes them. It exists in
// every language (/en, /es, /pt, /it, /de): its texts go through tr(), and the blocks about pages
// written in French only (the guides) or in French words (the reviews) show on the French one.
export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = parseLocale((await params).locale) ?? 'fr'
  const tr = await getTr(locale)
  const title = tr('VirtuAuto : vos photos de voitures en photos de showroom')
  const description = tr("Prenez la voiture sur votre parc, VirtuAuto la place dans un décor de concession en moins d'une minute, sans la modifier. Pour les garages et concessions. Essai gratuit, sans carte bancaire.")
  const alternates = localeAlternates('/', locale)
  return {
    title: { absolute: title },
    description,
    alternates,
    openGraph: { title, description, url: alternates.canonical, type: 'website', images: [{ url: '/compare/sportive/showroom-lumiere.webp' }] },
  }
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale) ?? 'fr'
  setRequestLocale(locale)
  const tr = await getTr(locale)
  const [pricing, testimonials] = await Promise.all([getPublicPricing(), getPublicTestimonials()])
  const { plans, packs, freeCredits, renderCost, retouchCost, presentationCost, presentationTextCost } = pricing
  const cheapestPack = packs.reduce((a, b) => (b.price < a.price ? b : a), packs[0])
  const freeRenders = Math.floor(freeCredits / renderCost)

  return (
    <>
      <LandingViewedTracker />
      <Hero freeRenders={freeRenders} withVideo={presentationCost != null} />
      <ThreeSteps />
      {presentationCost != null && <PresentationVideo videoCost={presentationCost} textCost={presentationTextCost} />}
      <GuidedPhotos />
      <AnnotatedRender />
      <TargetedRetouch retouchCost={retouchCost} />
      <TwoExamples />
      <OwnBackground />
      <BookDemo />

      <section id="tarifs" aria-labelledby="tarifs-title" className={cn('section-y', RULE)}>
        <div className="page-container">
          <h2 id="tarifs-title" className={cn(H2, 'max-w-[14em]')}>{tr('Des prix affichés, sans engagement.')}</h2>
          <p className={cn('mt-4 max-w-[38em] text-base md:text-xl', SOFT)}>
            {tr('Commencez avec {0} rendus offerts chaque mois. Passez à un abonnement quand vos annonces le demandent, résiliable à tout moment.', [freeRenders])}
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

      {/* The named customers, in every language. Until there are some, the approved reviews, which
          are written in French: the other editions leave them out. */}
      <CustomerStories items={CUSTOMER_STORIES} />
      {CUSTOMER_STORIES.length === 0 && locale === 'fr' && <Testimonials items={testimonials} />}

      {presentationCost != null && <VideoGallery />}

      <section id="faq" aria-labelledby="faq-title" className={cn('section-y', RULE)}>
        <div className="page-container">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 id="faq-title" className={cn(H2, 'max-w-[14em]')}>{tr('Vos questions, avant d\'essayer.')}</h2>
            <p className={SOFT}>
              {fr(tr('Une autre question ?'))} <Link href="/contact" className={TEXT_LINK}>{tr('Écrivez-nous')}</Link>.
            </p>
          </div>
          <Faq items={homeFaq({ freeCredits, renderCost, retouchCost, presentationCost, presentationTextCost }, tr)} columns={2} />
        </div>
      </section>

      <GuidesTeaser />
      <FinalCall freeRenders={freeRenders} />
    </>
  )
}
