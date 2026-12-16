// Monthly or yearly subscriptions (ported from Florelis, 2026-12-11): every plan also comes
// yearly, about 40 % cheaper, and the yearly option is the one preselected wherever plans are
// shown.
//
// A yearly subscriber gets the whole year's credits at once (twelve times the monthly
// allotment), valid until the yearly renewal. Stripe's yearly invoice is the period, exactly as
// the monthly one is, and fulfilment (fulfillment.ts) grants it the same way.
//
// Pure helpers only: no database, no Stripe, so the offline check (scripts/check-yearly-plans.ts)
// and client components can use them.

export type BillingInterval = 'month' | 'year'

// The plans sold both monthly and yearly.
export const PAID_PLANS = ['ESSENTIAL', 'PRO', 'BUSINESS'] as const
export type PaidPlan = (typeof PAID_PLANS)[number]

// Mini: a small entry plan sold yearly only, 10 € a month billed 120 € a year, for a dealer who
// publishes a few cars a month. It has no monthly Price: Checkout refuses Mini monthly
// (sellsInterval).
export const YEARLY_ONLY_PLANS = ['MINI'] as const
export type YearlyOnlyPlan = (typeof YEARLY_ONLY_PLANS)[number]

/** Every plan Checkout can sell, smallest first. */
export const SUBSCRIPTION_PLANS = [...YEARLY_ONLY_PLANS, ...PAID_PLANS] as const
export type SubscriptionPlanId = (typeof SUBSCRIPTION_PLANS)[number]

export function isSubscriptionPlan(value: unknown): value is SubscriptionPlanId {
  return (SUBSCRIPTION_PLANS as readonly unknown[]).includes(value)
}

export function isYearlyOnlyPlan(value: unknown): value is YearlyOnlyPlan {
  return (YEARLY_ONLY_PLANS as readonly unknown[]).includes(value)
}

/** Whether a plan is sold with this interval: Mini is yearly only, the others both ways. */
export function sellsInterval(plan: SubscriptionPlanId, interval: BillingInterval): boolean {
  return interval === 'year' || !isYearlyOnlyPlan(plan)
}

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === 'month' || value === 'year'
}

/** The env variable holding a plan's Stripe Price for an interval. */
export function priceEnvKey(plan: SubscriptionPlanId, interval: BillingInterval): string {
  return interval === 'year' ? `STRIPE_PRICE_${plan}_YEARLY` : `STRIPE_PRICE_${plan}`
}

/**
 * Whether yearly plans are offered. Off until the three yearly Stripe Prices exist and their ids
 * are set on Vercel (docs/mise-en-ligne.md, « Abonnements annuels »): Checkout cannot sell a
 * Price that does not exist, so until then every page shows the monthly plans only, as before.
 */
export function yearlyPlansEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return PAID_PLANS.every(plan => !!env[priceEnvKey(plan, 'year')])
}

/**
 * Whether Mini is sold: only alongside the other yearly plans (it lives on the yearly side of the
 * switch) and once its yearly Stripe Price is set on Vercel (STRIPE_PRICE_MINI_YEARLY).
 */
export function miniPlanEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return yearlyPlansEnabled(env) && !!env[priceEnvKey('MINI', 'year')]
}

/** Whether a plan can be bought right now with this interval. */
export function planOnSale(plan: SubscriptionPlanId, interval: BillingInterval, env: Record<string, string | undefined> = process.env): boolean {
  if (!sellsInterval(plan, interval)) return false
  if (isYearlyOnlyPlan(plan)) return miniPlanEnabled(env)
  return interval === 'month' || yearlyPlansEnabled(env)
}

/** Credits granted for one billing period: the month's allotment, or twelve of them at once. */
export function periodCredits(monthlyAllotment: number, interval: BillingInterval): number {
  return interval === 'year' ? monthlyAllotment * 12 : monthlyAllotment
}

// The ledger key of one granted period. Monthly keys keep the shape they have always
// had (sub:<id>:<periodEnd>:<plan>), so every existing grant keeps matching; yearly
// ones end in ":year", which keeps the two apart for the "keep your deal" floor (pricing.ts).
export function subscriptionPeriodKey(subscriptionId: string, periodEndUnix: number, plan: string, interval: BillingInterval): string {
  const key = `sub:${subscriptionId}:${periodEndUnix}:${plan}`
  return interval === 'year' ? `${key}:year` : key
}

/** The suffix every period key of this plan and interval ends with. */
export function periodKeySuffix(plan: string, interval: BillingInterval): string {
  return interval === 'year' ? `:${plan}:year` : `:${plan}`
}

/** Which interval a granted period was, read back from its ledger key. */
export function intervalFromPeriodKey(key: string | null | undefined): BillingInterval {
  return key?.endsWith(':year') ? 'year' : 'month'
}

/**
 * How the subscription a plan change replaces is stopped (fulfillment.ts). The
 * unused days are credited only when leaving a MONTHLY plan. A year's credits are granted at
 * once, so crediting the unused months would hand the money back for credits already spendable:
 * subscribe to a year, spend it all, switch, recover eleven twelfths of the price.
 *
 * `invoice_now` is what makes the credit real: without it Stripe leaves the proration pending on
 * a subscription that will never be invoiced again. Nor is an unpaid period (past_due) credited.
 */
export function replacedSubscriptionStop(interval: BillingInterval, status: string): { prorate: boolean; invoice_now: boolean } {
  const credited = interval === 'month' && status === 'active'
  return { prorate: credited, invoice_now: credited }
}

/**
 * Whether the last granted period is a year of ANOTHER subscription that is still running: the
 * customer is leaving a paid year, with no money back, so the credits left of it stay theirs.
 * Read from the ledger key rather than from Stripe, so every racing fulfilment trigger agrees.
 */
export function leavesPaidYear(lastPeriodKey: string | null | undefined, subscriptionId: string, now: Date = new Date()): boolean {
  const year = /^sub:([^:]+):(\d+):[^:]+:year$/.exec(lastPeriodKey ?? '')
  return !!year && year[1] !== subscriptionId && Number(year[2]) * 1000 > now.getTime()
}

/**
 * What the yearly price is worth next to twelve monthly payments, for the cards: the monthly
 * equivalent, the amount saved over a year and the discount in whole percents (rounded down, so
 * the page never promises more than it gives).
 */
export function yearlySaving(monthlyPrice: number, yearlyPrice: number): { perMonth: number; saving: number; percent: number } {
  const full = monthlyPrice * 12
  const perMonth = Math.round((yearlyPrice / 12) * 100) / 100
  if (full <= 0) return { perMonth, saving: 0, percent: 0 }
  return {
    perMonth,
    saving: Math.max(0, full - yearlyPrice),
    percent: Math.max(0, Math.floor((1 - yearlyPrice / full) * 100)),
  }
}
