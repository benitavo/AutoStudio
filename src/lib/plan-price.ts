// What a plan's card shows for an interval: the same figures on the home page, /pricing, the
// billing page and the editor's payment window. Pure, for client components.
import { yearlySaving, type BillingInterval } from './billing-interval'
import type { Tr } from '@/i18n/tr-core'

export interface PricedPlan {
  id: string
  price: number
  credits: number
  /** A whole year, in euros; absent while the yearly Stripe Prices are not set up. */
  yearlyPrice?: number
  /** Mini: `price` is then its year spread over twelve months. */
  yearlyOnly?: boolean
}

export interface ShownPrice {
  perMonth: number
  /** The monthly price struck out beside it. */
  before?: number
  /** Charged once a year. */
  billedYearly?: number
  /** Credits, per year for a yearly plan (granted at once), else per month. */
  credits: number
  interval: BillingInterval
}

export function shownPrice(plan: PricedPlan, interval: BillingInterval): ShownPrice {
  if (interval === 'year' && plan.yearlyPrice) {
    const { perMonth } = yearlySaving(plan.price, plan.yearlyPrice)
    return { perMonth, before: plan.yearlyOnly ? undefined : plan.price, billedYearly: plan.yearlyPrice, credits: plan.credits * 12, interval: 'year' }
  }
  return { perMonth: plan.price, credits: plan.credits, interval: 'month' }
}

/** The smallest yearly discount among the plans: what « −40 % » may promise for all of them. */
export function yearlyPercent(plans: PricedPlan[]): number {
  const all = plans.filter(p => p.yearlyPrice && !p.yearlyOnly).map(p => yearlySaving(p.price, p.yearlyPrice!).percent)
  return all.length ? Math.min(...all) : 0
}

/** The monthly side leaves Mini out: it is sold yearly only. */
export function plansFor<T extends PricedPlan>(plans: T[], interval: BillingInterval): T[] {
  return plans.filter(p => interval === 'year' || !p.yearlyOnly)
}

export function euros(amount: number, intl: string): string {
  return new Intl.NumberFormat(intl, { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount)
}

/** Price of one render on a plan, in euros (the plan's price over its credits, one render = renderCost credits). */
export function pricePerRender(plan: { price: number; credits: number }, renderCost: number): number {
  if (plan.price === 0 || plan.credits === 0) return 0
  return (plan.price / plan.credits) * renderCost
}

/** The photos one car's listing takes, in every price « par voiture » the site shows. */
export const PHOTOS_PER_CAR = 5

/** What one car costs on a plan or a pack, in euros to the cent, all its credits used; 0 when free. */
export function pricePerCar(plan: { price: number; credits: number }, renderCost: number): number {
  return Math.round(pricePerRender(plan, renderCost) * PHOTOS_PER_CAR * 100) / 100
}

/** The whole cars a number of credits covers. */
export function carsFor(credits: number, renderCost: number): number {
  return Math.floor(credits / (renderCost * PHOTOS_PER_CAR))
}

export function creditsText(shown: ShownPrice, tr: Tr): string {
  const n = shown.credits.toLocaleString(tr.intl)
  return tr(shown.interval === 'year' ? '{0} crédits / an, donnés en une fois' : '{0} crédits / mois', [n])
}
