import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { getPricingConfig, activePromo } from '@/lib/pricing'
import { listPlans } from '@/lib/plans.server'
import { localeAlternates } from '@/lib/seo'
import { parseLocale } from '@/i18n/detect'
import { LandingViewedTracker } from './_components/LandingViewedTracker'
import { StudioLanding, type StudioPlan } from './_studio/StudioLanding'

// The home page: one scene, a studio in an old garage around one real car, travelled by the
// scroll (see _studio/scene.ts). The previous home page is kept whole in _legacy/HomeLegacy.tsx.
//
// Prices come from PricingConfig like everywhere else (never hardcoded): the page is static and
// refreshed within this window when an admin changes them.
export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'studio.meta' })
  return { title: { absolute: t('title') }, description: t('description'), alternates: localeAlternates('/', parseLocale(locale) ?? 'fr') }
}

async function getPlans(): Promise<StudioPlan[]> {
  const config = await getPricingConfig()
  const promo = activePromo(config)
  const plans: StudioPlan[] = listPlans(config)
  return plans.map(p => (promo && promo.plan === p.id ? { ...p, promoPrice: promo.discountedPrice, promoLabel: promo.label } : p))
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale)
  const plans = await getPlans()
  return (
    <>
      <LandingViewedTracker />
      <StudioLanding plans={plans} />
    </>
  )
}
