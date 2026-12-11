import type { PricingConfig } from '@/generated/prisma/client'
import { miniPlanEnabled, yearlyPlansEnabled } from './billing-interval'
import type { PricedPlan } from './plan-price'

export type PlanId = 'FREE' | 'MINI' | 'ESSENTIAL' | 'PRO' | 'BUSINESS'
export interface ListedPlan extends PricedPlan {
  id: PlanId
  label: string
}

// Every plan on sale right now, smallest first, with its yearly price once the yearly Stripe
// Prices exist. The one list behind the home page, /pricing and /api/pricing.
export function listPlans(config: PricingConfig): ListedPlan[] {
  const yearly = yearlyPlansEnabled()
  return [
    { id: 'FREE', label: 'Découverte', price: 0, credits: config.freeCredits },
    ...(miniPlanEnabled()
      ? [{ id: 'MINI' as const, label: 'Mini', price: Math.round((config.miniYearlyPrice / 12) * 100) / 100, credits: config.miniCredits, yearlyPrice: config.miniYearlyPrice, yearlyOnly: true }]
      : []),
    { id: 'ESSENTIAL', label: 'Essentiel', price: config.essentialPrice, credits: config.essentialCredits, ...(yearly && { yearlyPrice: config.essentialYearlyPrice }) },
    { id: 'PRO', label: 'Pro', price: config.proPrice, credits: config.proCredits, ...(yearly && { yearlyPrice: config.proYearlyPrice }) },
    { id: 'BUSINESS', label: 'Business', price: config.businessPrice, credits: config.businessCredits, ...(yearly && { yearlyPrice: config.businessYearlyPrice }) },
  ]
}
