import type { FulfillmentOutcome } from '@/lib/fulfillment'
import { ANALYTICS_EVENTS } from './events'
import { trackServerEvent } from './server'

/**
 * Subscription Purchased, from whichever Stripe event or page load granted the subscription's first
 * period: it used to come from customer.subscription.created alone, and was lost whenever another won.
 */
export function trackSubscriptionPurchased(outcome: FulfillmentOutcome, amountCents: number | null | undefined): void {
  if (outcome.status !== 'fulfilled' || !outcome.firstPeriod || !outcome.userId || !outcome.plan) return
  trackServerEvent(ANALYTICS_EVENTS.SUBSCRIPTION_PURCHASED, {
    userId: outcome.userId,
    email: outcome.email ?? null,
    plan: outcome.plan,
    remainingCredits: outcome.totalCredits ?? 0,
    workspaceId: outcome.workspaceId,
    amount: amountCents ?? undefined,
    interval: outcome.interval,
  })
}
