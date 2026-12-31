import { PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE } from './presentation-video/plan'
import { getPricingConfig, activePromo, creditPacks, listAiFeatures, type CreditPack } from './pricing'
import { isVideoProviderConfigured } from './marketing-video/provider'
import { listPlans, type PlanId } from './plans.server'
import { euros as formatEuros, pricePerRender, type PricedPlan } from './plan-price'
import { CAR_BACKGROUNDS } from './carBackgrounds'
import { trKey } from '@/i18n/tr-core'

// What the public pages show about prices, read from PricingConfig and AiFeature like the rest of
// the product (never hardcoded): the plans, the credit packs and what one render costs. Every plan
// has every feature: plans differ by their number of credits and their support. The plans on sale
// (Mini and the yearly prices only once their Stripe Prices exist) come from listPlans(), the list
// behind /api/pricing too. Texts are French keys, translated where they are shown (tr).

export type { PlanId }
export { pricePerRender }

/** A line of a plan's card: a French key, and the figures it takes. notIncluded: shown without a tick. */
export interface PlanFeature { text: string; args?: number[]; notIncluded?: boolean }

export interface PublicPlan extends PricedPlan {
  id: PlanId
  name: string
  pitch: string
  promoPrice?: number
  promoLabel?: string
  features: PlanFeature[]
  featured: boolean
  cta: string
  href: string
}

/** What the editor offers (carBackgrounds.ts), counted here so that no page states it by hand. */
export const DECOR_COUNT = CAR_BACKGROUNDS.length
/** Takes DECOR_COUNT. */
export const DECORS_TEXT = trKey('{0} décors : studios, showrooms, extérieurs')

const EVERYTHING: PlanFeature = { text: trKey('Toutes les fonctionnalités') }

const META: Record<PlanId, Pick<PublicPlan, 'name' | 'pitch' | 'features' | 'featured' | 'cta' | 'href'>> = {
  FREE: {
    name: trKey('Découverte'),
    pitch: trKey('Pour essayer sur vos propres voitures.'),
    features: [{ text: DECORS_TEXT, args: [DECOR_COUNT] }, { text: trKey('Votre fond et votre logo') }, { text: trKey('Téléchargement en haute définition') }, { text: trKey('Sans carte bancaire') }],
    featured: false,
    cta: trKey('Commencer gratuitement'),
    href: '/signup',
  },
  MINI: {
    name: trKey('Mini'),
    pitch: trKey('Pour un vendeur qui publie quelques annonces par mois.'),
    features: [EVERYTHING, { text: trKey('Support prioritaire') }],
    featured: false,
    cta: trKey('Choisir Mini'),
    href: '/signup?plan=mini',
  },
  ESSENTIAL: {
    name: trKey('Essentiel'),
    pitch: trKey('Pour un garage qui publie chaque semaine.'),
    features: [EVERYTHING, { text: trKey('Support prioritaire') }],
    featured: true,
    cta: trKey('Choisir Essentiel'),
    href: '/signup?plan=essential',
  },
  PRO: {
    name: trKey('Pro'),
    pitch: trKey('Pour une concession qui rentre du stock chaque jour.'),
    features: [EVERYTHING, { text: trKey('Support dédié') }],
    featured: false,
    cta: trKey('Choisir Pro'),
    href: '/signup?plan=pro',
  },
  BUSINESS: {
    name: trKey('Business'),
    pitch: trKey('Pour les groupes et les gros volumes.'),
    features: [EVERYTHING, { text: trKey('Support dédié prioritaire') }],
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
  /** The month's free credits don't pay for a presentation video: the pages must then say so. */
  videoNeedsPaidCredits: boolean
}> {
  const [config, features] = await Promise.all([getPricingConfig(), listAiFeatures()])
  const promo = activePromo(config)
  // At least 1 for display: an admin may set a cost to 0 (free renders for a while), and the
  // pages divide by it ("x rendus offerts", price per render). They then show 1 credit, a
  // figure in the customer's favour, rather than "Infinity".
  const cost = (key: string) => Math.max(1, features.find(f => f.key === key)?.creditCost ?? 1)
  const enabled = (key: string) => features.find(f => f.key === key)?.enabled !== false
  const presentationCost = enabled(PRESENTATION_FEATURE) ? cost(PRESENTATION_FEATURE) : null
  const videoNeedsPaidCredits = presentationCost != null && config.freeCredits < presentationCost
  const plans: PublicPlan[] = listPlans(config).map(({ id, price, credits, yearlyPrice, yearlyOnly }) => ({
    id, price, credits, yearlyPrice, yearlyOnly,
    ...META[id],
    ...(id === 'FREE' && videoNeedsPaidCredits
      ? { features: [...META.FREE.features, { text: trKey('Vidéo de présentation ({0} crédits) : avec un pack ou un forfait'), args: [presentationCost!], notIncluded: true }] }
      : id === 'FREE' && presentationCost != null
        ? { features: [...META.FREE.features, { text: trKey('De quoi essayer la vidéo de présentation') }] }
        : {}),
    ...(promo && promo.plan === id ? { promoPrice: promo.discountedPrice, promoLabel: promo.label } : {}),
  }))
  return {
    plans,
    packs: creditPacks(config),
    freeCredits: config.freeCredits,
    renderCost: cost('imageGeneration'),
    retouchCost: cost('imageRetouch'),
    // The presentation video (/app/video) and the text added to it; null when an admin switched it off.
    presentationCost,
    videoNeedsPaidCredits,
    presentationTextCost: enabled(PRESENTATION_TEXT_FEATURE) ? cost(PRESENTATION_TEXT_FEATURE) : null,
    // Same rule as /api/pricing, which the app reads: a video is offered only if it can be made.
    videoCost: features.find(f => f.key === 'marketingVideo')?.enabled && isVideoProviderConfigured() ? cost('marketingVideo') : null,
  }
}

/** A price in euros, in the page's number format (plan-price.ts, shared with the client cards). */
export function euros(n: number, intl = 'fr-FR'): string {
  return formatEuros(n, intl)
}
