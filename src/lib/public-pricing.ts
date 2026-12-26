import { PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE } from './presentation-video/plan'
import { getPricingConfig, activePromo, creditPacks, listAiFeatures, type CreditPack } from './pricing'
import { isVideoProviderConfigured } from './marketing-video/provider'
import { listPlans, type PlanId } from './plans.server'
import { euros as formatEuros, pricePerRender, type PricedPlan } from './plan-price'
import { trKey } from '@/i18n/tr-core'

// What the public pages show about prices, read from PricingConfig and AiFeature like the rest of
// the product (never hardcoded): the plans, the credit packs and what one render costs. Every plan
// has every feature: plans differ by their number of credits and their support. The plans on sale
// (Mini and the yearly prices only once their Stripe Prices exist) come from listPlans(), the list
// behind /api/pricing too. Texts are French keys, translated where they are shown (tr).

export type { PlanId }
export { pricePerRender }

export interface PublicPlan extends PricedPlan {
  id: PlanId
  name: string
  pitch: string
  promoPrice?: number
  promoLabel?: string
  features: string[]
  featured: boolean
  cta: string
  href: string
}

const META: Record<PlanId, Pick<PublicPlan, 'name' | 'pitch' | 'features' | 'featured' | 'cta' | 'href'>> = {
  FREE: {
    name: trKey('Découverte'),
    pitch: trKey('Pour essayer sur vos propres voitures.'),
    features: [trKey('Les 4 décors, votre fond et votre logo'), trKey('Téléchargement en haute définition'), trKey('Sans carte bancaire')],
    featured: false,
    cta: trKey('Commencer gratuitement'),
    href: '/signup',
  },
  MINI: {
    name: trKey('Mini'),
    pitch: trKey('Pour un vendeur qui publie quelques annonces par mois.'),
    features: [trKey('Toutes les fonctionnalités'), trKey('Support prioritaire')],
    featured: false,
    cta: trKey('Choisir Mini'),
    href: '/signup?plan=mini',
  },
  ESSENTIAL: {
    name: trKey('Essentiel'),
    pitch: trKey('Pour un garage qui publie chaque semaine.'),
    features: [trKey('Toutes les fonctionnalités'), trKey('Support prioritaire')],
    featured: true,
    cta: trKey('Choisir Essentiel'),
    href: '/signup?plan=essential',
  },
  PRO: {
    name: trKey('Pro'),
    pitch: trKey('Pour une concession qui rentre du stock chaque jour.'),
    features: [trKey('Toutes les fonctionnalités'), trKey('Support dédié')],
    featured: false,
    cta: trKey('Choisir Pro'),
    href: '/signup?plan=pro',
  },
  BUSINESS: {
    name: trKey('Business'),
    pitch: trKey('Pour les groupes et les gros volumes.'),
    features: [trKey('Toutes les fonctionnalités'), trKey('Support dédié prioritaire')],
    featured: false,
    cta: trKey('Choisir Business'),
    href: '/signup?plan=business',
  },
}

export async function getPublicPricing(): Promise<{
  plans: PublicPlan[]
  packs: CreditPack[]
  freeCredits: number
  renderCost: number
  retouchCost: number
  /** null when the app can't make videos (feature off, or no provider key): pages then don't offer them. */
  videoCost: number | null
  presentationCost: number | null
  presentationTextCost: number | null
}> {
  const [config, features] = await Promise.all([getPricingConfig(), listAiFeatures()])
  const promo = activePromo(config)
  const plans: PublicPlan[] = listPlans(config).map(({ id, price, credits, yearlyPrice, yearlyOnly }) => ({
    id, price, credits, yearlyPrice, yearlyOnly,
    ...META[id],
    ...(promo && promo.plan === id ? { promoPrice: promo.discountedPrice, promoLabel: promo.label } : {}),
  }))
  // At least 1 for display: an admin may set a cost to 0 (free renders for a while), and the
  // pages divide by it ("x rendus offerts", price per render). They then show 1 credit, a
  // figure in the customer's favour, rather than "Infinity".
  const cost = (key: string) => Math.max(1, features.find(f => f.key === key)?.creditCost ?? 1)
  const enabled = (key: string) => features.find(f => f.key === key)?.enabled !== false
  return {
    plans,
    packs: creditPacks(config),
    freeCredits: config.freeCredits,
    renderCost: cost('imageGeneration'),
    retouchCost: cost('imageRetouch'),
    // The presentation video (/app/video) and the text added to it; null when an admin switched it off.
    presentationCost: enabled(PRESENTATION_FEATURE) ? cost(PRESENTATION_FEATURE) : null,
    presentationTextCost: enabled(PRESENTATION_TEXT_FEATURE) ? cost(PRESENTATION_TEXT_FEATURE) : null,
    // Same rule as /api/pricing, which the app reads: a video is offered only if it can be made.
    videoCost: features.find(f => f.key === 'marketingVideo')?.enabled && isVideoProviderConfigured() ? cost('marketingVideo') : null,
  }
}

/** A price in euros, in the page's number format (plan-price.ts, shared with the client cards). */
export function euros(n: number, intl = 'fr-FR'): string {
  return formatEuros(n, intl)
}
