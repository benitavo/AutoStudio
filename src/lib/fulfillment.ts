// Turning a completed Stripe payment into a plan and credits. This is the ONLY place that
// happens, and it is safe to call as often as you like from as many triggers as you like.
//
// Why it exists (ported from Florelis): fulfilment used to live solely in the Stripe webhook,
// which made the webhook a single point of failure. In September 2026 a Florelis customer paid,
// the webhook endpoint pointed at a stale Vercel alias that answered with a redirect, and he sat
// on the FREE plan with zero credits for four days. Nothing alerted anyone. So fulfilment is now
// driven by several independent triggers:
//
//   1. the Stripe webhook            — normal path, arrives within seconds
//   2. the post-checkout page load   — safety net, runs when the customer lands back
//   3. any future replay/backfill    — same function, same guarantees
//
// They race on purpose. Exactly-once is enforced by the unique `fulfillmentKey` column on
// CreditTransaction: the winner inserts the ledger row, the loser's whole transaction rolls
// back on the constraint. Application code never asks "did someone already do this?", the
// check-then-act pattern that quietly double-grants under concurrency.
import type Stripe from 'stripe'
import { db } from './db'
import { getStripe, type SubscriptionPlan, type CreditPackId } from './stripe'
import { getPricingConfig, creditPacks, creditsForSubscriptionPeriod, monthlyCreditsForPlan } from './pricing'
import { resetMonthlyCredits, type CreditBalance } from './credits'
import { findCreditCode, firstPeriodExtra } from './credit-codes'
import { SUBSCRIPTION_PLANS, isSubscriptionPlan, leavesPaidYear, priceEnvKey, replacedSubscriptionStop, sellsInterval, subscriptionPeriodKey, type BillingInterval } from './billing-interval'

export interface FulfillmentOutcome {
  /** fulfilled = this call did the work; already_fulfilled = someone beat us to it (both are success) */
  status: 'fulfilled' | 'already_fulfilled' | 'skipped'
  /** only set on 'skipped', to say why nothing happened */
  reason?: string
  workspaceId?: string
  plan?: SubscriptionPlan
  interval?: BillingInterval
  previousPlan?: string
  planChanged?: boolean
  /** The first period ever granted on this subscription: a purchase, not a renewal nor a change of plan. */
  firstPeriod?: boolean
  creditsGranted?: number
  totalCredits?: number
  userId?: string
  email?: string | null
}

// Prisma reports a unique-constraint violation as code P2002. Matched structurally rather than
// with instanceof so this doesn't depend on the generated client's error class identity.
function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'P2002'
}

// Stripe API 2025-03-31.basil moved the billing period onto each subscription item; webhook
// payloads follow the API version set on the endpoint in the dashboard, so both shapes are read.
// This value decides the renewal date *and* the period half of the idempotency key — getting it
// wrong would either re-grant credits on every event or never grant them again.
export function currentPeriodEnd(subscription: Stripe.Subscription): number | null {
  const sub = subscription as unknown as {
    current_period_end?: number
    items?: { data?: Array<{ current_period_end?: number }> }
  }
  return sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null
}

// The invoice's subscription moved under parent.subscription_details in the same API version.
export function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const shape = invoice as unknown as {
    subscription?: string | { id: string } | null
    parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null
  }
  const subscription = shape.subscription ?? shape.parent?.subscription_details?.subscription
  if (!subscription) return null
  return typeof subscription === 'string' ? subscription : subscription.id
}

// The price decides the plan; checkout's metadata is only a fallback. A plan switched in the
// Stripe customer portal keeps the metadata written at checkout, so reading it first would
// leave the workspace on its old plan.
export function planFromSubscription(subscription: Stripe.Subscription, fallback?: string): SubscriptionPlan | null {
  const priceId = subscription.items.data[0]?.price.id
  for (const plan of SUBSCRIPTION_PLANS) {
    for (const interval of ['month', 'year'] as const) {
      if (priceId && sellsInterval(plan, interval) && process.env[priceEnvKey(plan, interval)] === priceId) return plan
    }
  }
  const metaPlan = subscription.metadata?.plan ?? fallback
  return isSubscriptionPlan(metaPlan) ? metaPlan : null
}

// Monthly or yearly, from the Price actually billed rather than the checkout metadata: a switch
// made later in Stripe's customer portal changes the Price, never the metadata.
function intervalFromSubscription(subscription: Stripe.Subscription): BillingInterval {
  return subscription.items.data[0]?.price.recurring?.interval === 'year' ? 'year' : 'month'
}

/** Stripe no longer knows the object: a subscription of another account or mode, or erased. */
export function isMissingAtStripe(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === 'resource_missing'
}

/** A subscription as it is now, with the invoice that tells whether its period is paid (periodIsPaid). */
export function readSubscription(id: string): Promise<Stripe.Subscription> {
  return getStripe().subscriptions.retrieve(id, { expand: ['latest_invoice'] })
}

// At a renewal Stripe opens the new period and calls the subscription « active » about an hour before
// it charges the card: only its latest invoice says whether the period is paid. An invoice settled
// without money (a 100 % code) is « paid » too. No invoice at all: nothing contradicts the status.
async function periodIsPaid(subscription: Stripe.Subscription): Promise<boolean> {
  if (subscription.status === 'trialing') return true
  if (subscription.status !== 'active') return false
  const latest = subscription.latest_invoice
  const invoice = typeof latest === 'string' ? await getStripe().invoices.retrieve(latest) : latest
  return !invoice || invoice.status === 'paid'
}

/**
 * The end of a workspace's subscription: back to the free plan, whose trial credits are not given
 * again (monthly credits to 0), those bought kept.
 * Its new balance; null when the workspace is on another subscription, or already back.
 */
export async function endSubscription(workspaceId: string, subscriptionId: string): Promise<CreditBalance | null> {
  const ended = await db.workspace.updateMany({
    where: {
      id: workspaceId,
      OR: [{ stripeSubscriptionId: subscriptionId }, { stripeSubscriptionId: null, plan: { not: 'FREE' } }],
    },
    data: { plan: 'FREE', subscriptionStatus: 'canceled', stripeSubscriptionId: null, cancelAtPeriodEnd: false },
  })
  return ended.count ? resetMonthlyCredits(workspaceId) : null
}

const isLive = (status: Stripe.Subscription.Status) => status === 'active' || status === 'trialing' || status === 'past_due'

// Grants one billing period's worth of credits, exactly once: a month's allotment, or the whole
// year's at once for a yearly subscription (billing-interval.ts).
//
// The key carries the plan as well as the period so a mid-cycle upgrade (ESSENTIAL -> PRO,
// same period_end) correctly grants the new tier's allotment instead of being mistaken for a
// replay of the event we already processed.
async function grantSubscriptionPeriod(params: {
  workspaceId: string
  plan: SubscriptionPlan
  interval: BillingInterval
  subscriptionId: string
  periodEndUnix: number
  /** creditCode from the checkout metadata (credit-codes.ts), if the customer entered one. */
  creditCode?: string
  /** When the subscription started: a code valid at checkout stays valid for its first period. */
  startedAt?: Date
}): Promise<{ granted: boolean; credits: number; total: number; firstPeriod: boolean }> {
  const config = await getPricingConfig()
  const fresh = await creditsForSubscriptionPeriod(config, params)
  const key = subscriptionPeriodKey(params.subscriptionId, params.periodEndUnix, params.plan, params.interval)
  const code = findCreditCode(params.creditCode, params.workspaceId, params.startedAt)
  // A code's extra is worked out on one month, whatever the interval: « twice the credits the
  // first month » on a yearly plan adds one month's worth to the year, not a second year.
  const codeBase = params.interval === 'year' ? monthlyCreditsForPlan(config, params.plan) : fresh

  try {
    const result = await db.$transaction(async (tx) => {
      // A credit code tops up the subscription's first period only, and once per workspace:
      // any earlier grant on this subscription (a renewal, a mid-cycle upgrade) or an earlier
      // use of the code means no extra. Read inside the transaction, so a racing trigger that
      // loses on the period key below rolls this back with everything else.
      let extra = 0
      // The unused monthly credits the reset below overwrites: lost with the period they came
      // from, except when the customer leaves a year already paid for (leavesPaidYear). Those
      // move to the bonus credits, which no later reset touches.
      const before = await tx.workspace.findUnique({
        where: { id: params.workspaceId },
        select: { monthlyCredits: true },
      })
      const lastReset = await tx.creditTransaction.findFirst({
        where: { workspaceId: params.workspaceId, reason: 'MONTHLY_RESET' },
        orderBy: { createdAt: 'desc' },
        select: { fulfillmentKey: true },
      })
      const earlierPeriod = await tx.creditTransaction.findFirst({
        where: { workspaceId: params.workspaceId, fulfillmentKey: { startsWith: `sub:${params.subscriptionId}:` } },
        select: { id: true },
      })
      const unused = Math.max(0, before?.monthlyCredits ?? 0)
      const kept = leavesPaidYear(lastReset?.fulfillmentKey, params.subscriptionId) ? unused : 0
      if (code) {
        const codeKey = `code:${code.code}:${params.workspaceId}`
        const codeUsed = earlierPeriod ? null : await tx.creditTransaction.findUnique({
          where: { fulfillmentKey: codeKey },
          select: { id: true },
        })
        if (!earlierPeriod && !codeUsed) extra = firstPeriodExtra(code, codeBase)
      }

      const updated = await tx.workspace.update({
        where: { id: params.workspaceId },
        data: {
          monthlyCredits: fresh + extra,
          ...(kept > 0 ? { bonusCredits: { increment: kept } } : {}),
          lastCreditReset: new Date(),
          // A fresh cycle is a fresh chance to hit the wall again.
          creditsExhaustedEmailSentAt: null,
          creditsExhaustedFollowupSentAt: null,
        },
        select: { monthlyCredits: true, bonusCredits: true },
      })
      // Inserted second but it is still the gate: a duplicate key aborts the whole
      // transaction, rolling the credit write above back with it.
      const total = updated.monthlyCredits + updated.bonusCredits
      // Explicit timestamps keep the history in order: the code's line comes after the reset.
      const at = new Date()
      await tx.creditTransaction.create({
        data: {
          workspaceId: params.workspaceId,
          // The plan's figure, never the bonus: the "keep your deal" floor in pricing.ts reads
          // this delta, and the next renewal must go back to the normal allotment.
          delta: fresh,
          balanceAfter: total - extra - kept,
          reason: 'MONTHLY_RESET',
          bucket: 'monthly',
          fulfillmentKey: key,
          notes: params.interval === 'year'
            ? `Yearly credits set to ${fresh} for plan ${params.plan} (twelve months at once)`
            : `Monthly credits set to ${fresh} for plan ${params.plan}`,
          createdAt: at,
        },
      })
      if (code && extra > 0) {
        await tx.creditTransaction.create({
          data: {
            workspaceId: params.workspaceId,
            delta: extra,
            balanceAfter: total - kept,
            reason: 'ADJUSTMENT',
            bucket: 'monthly',
            fulfillmentKey: `code:${code.code}:${params.workspaceId}`,
            notes: `Code ${code.code}: ${fresh + extra} credits for the first ${params.interval}. ${code.note}`,
            createdAt: new Date(at.getTime() + 1),
          },
        })
      }
      if (kept > 0) {
        await tx.creditTransaction.create({
          data: {
            workspaceId: params.workspaceId,
            delta: kept,
            balanceAfter: total,
            reason: 'ADJUSTMENT',
            bucket: 'bonus',
            notes: `${kept} unused credits of the previous yearly subscription kept on a plan change`,
            createdAt: new Date(at.getTime() + 2),
          },
        })
      }
      return { credits: fresh + extra, total, firstPeriod: !earlierPeriod }
    })
    return { granted: true, ...result }
  } catch (err) {
    if (!isUniqueViolation(err)) throw err
    const ws = await db.workspace.findUnique({
      where: { id: params.workspaceId },
      select: { monthlyCredits: true, bonusCredits: true },
    })
    return { granted: false, credits: 0, total: (ws?.monthlyCredits ?? 0) + (ws?.bonusCredits ?? 0), firstPeriod: false }
  }
}

// Applies a subscription's current state to its workspace: plan, status, renewal date, and the
// current period's credits. Safe to call on subscription.created, subscription.updated,
// invoice.paid, or from the post-checkout reconciliation — whichever happens to arrive.
export async function fulfillSubscription(
  subscription: Stripe.Subscription,
  opts: { fallbackMetadata?: Stripe.Metadata | null } = {},
): Promise<FulfillmentOutcome> {
  const meta = { ...(opts.fallbackMetadata ?? {}), ...(subscription.metadata ?? {}) }
  const workspaceId = meta.workspaceId
  if (!workspaceId) return { status: 'skipped', reason: 'no workspaceId in subscription or session metadata' }

  // Over, or never paid for: nothing to sync. Without this, the success page of an old Checkout
  // opened again after a cancellation put the workspace back on its paid plan, attached to a dead
  // subscription, and the monthly job that refills free accounts no longer saw it.
  if (['canceled', 'incomplete_expired', 'incomplete'].includes(subscription.status)) {
    return { status: 'skipped', reason: `subscription ${subscription.id} is "${subscription.status}"` }
  }

  const plan = planFromSubscription(subscription, meta.plan)
  if (!plan) return { status: 'skipped', reason: `could not resolve plan for subscription ${subscription.id}` }

  const interval = intervalFromSubscription(subscription)

  const periodEndUnix = currentPeriodEnd(subscription)
  if (!periodEndUnix) return { status: 'skipped', reason: `no current_period_end on subscription ${subscription.id}` }

  const existing = await db.workspace.findUnique({ where: { id: workspaceId }, select: { plan: true, stripeSubscriptionId: true } })
  if (!existing) return { status: 'skipped', reason: `workspace ${workspaceId} not found` }

  // A workspace has one subscription. A plan change or a switch to yearly made from
  // /app/billing goes through a new Checkout, so a second subscription appears beside the
  // first; the newer one wins and the older one is stopped below. An event about the older one
  // arriving late (a retried invoice, its own cancellation) must not take the account back.
  const previousSubscriptionId = existing.stripeSubscriptionId && existing.stripeSubscriptionId !== subscription.id
    ? existing.stripeSubscriptionId
    : null
  const paid = await periodIsPaid(subscription)
  let replaced: Stripe.Subscription | null = null
  if (previousSubscriptionId) {
    const other = await getStripe().subscriptions.retrieve(previousSubscriptionId).catch(() => null)
    const otherIsNewer = !!other && isLive(other.status) && other.start_date > subscription.start_date
    if (otherIsNewer || !isLive(subscription.status)) {
      return { status: 'skipped', reason: `subscription ${subscription.id} superseded by ${previousSubscriptionId}` }
    }
    // The workspace stays on the subscription it has until the new one is paid for: moved before, the
    // older one would no longer be known here and would run on, unstopped, beside it.
    if (!paid) return { status: 'skipped', reason: `subscription ${subscription.id} is not paid for yet, kept on ${previousSubscriptionId}` }
    if (other && other.status !== 'canceled' && other.status !== 'incomplete_expired') replaced = other
    if (!other) console.error('[fulfillment] could not read the previous subscription, left running:', previousSubscriptionId)
  }

  const previousPlan = existing.plan
  const planChanged = previousPlan !== plan

  // Always re-synced, never gated: writing the same values twice costs nothing, and it
  // self-heals a row that drifted while the webhook was down.
  await db.workspace.update({
    where: { id: workspaceId },
    data: {
      plan,
      stripeSubscriptionId: subscription.id,
      subscriptionStatus: subscription.status,
      renewalDate: new Date(periodEndUnix * 1000),
      // Kept in sync here too, so a cancellation made from Stripe's own portal (or undone
      // there) is reflected in the app rather than only the one made via our button.
      cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false,
    },
  })

  // Credits are only for a period that is actually paid for: not for a renewal whose card is not
  // charged yet, nor one whose payment failed (`past_due`). The plan fields above are still synced,
  // and the grant happens on the invoice.paid event that follows once the payment clears.
  if (!paid) {
    return {
      status: 'skipped',
      reason: `subscription ${subscription.id} is "${subscription.status}", its period not paid for`,
      workspaceId, plan, previousPlan, planChanged,
      userId: meta.userId,
      email: meta.email || null,
    }
  }

  // Only once the new subscription is paid for: the customer is never left with neither. Stopped
  // at once; the unused days of a monthly plan become a credit on the customer's Stripe balance,
  // taken off their next invoice, those of a year do not (replacedSubscriptionStop). Its deletion event then finds
  // another subscription on the workspace and changes nothing (webhooks/stripe, deleted).
  if (replaced) {
    await getStripe().subscriptions.cancel(replaced.id, replacedSubscriptionStop(intervalFromSubscription(replaced), replaced.status)).catch((err) => {
      // Already cancelled by a racing trigger is fine; anything else must be seen.
      console.error('[fulfillment] could not stop the replaced subscription', replaced!.id, err instanceof Error ? err.message : err)
    })
  }

  const { granted, credits, total, firstPeriod } = await grantSubscriptionPeriod({
    workspaceId,
    plan,
    interval,
    subscriptionId: subscription.id,
    periodEndUnix,
    creditCode: meta.creditCode,
    startedAt: subscription.start_date ? new Date(subscription.start_date * 1000) : undefined,
  })

  return {
    status: granted ? 'fulfilled' : 'already_fulfilled',
    workspaceId, plan, interval, previousPlan, planChanged, firstPeriod,
    creditsGranted: credits,
    totalCredits: total,
    userId: meta.userId,
    email: meta.email || null,
  }
}

// Grants a one-time credit pack, exactly once, keyed on the Checkout session that paid for it.
async function fulfillPackPurchase(session: Stripe.Checkout.Session): Promise<FulfillmentOutcome> {
  const workspaceId = session.metadata?.workspaceId
  const pack = session.metadata?.pack as CreditPackId | undefined
  if (!workspaceId || !pack) return { status: 'skipped', reason: 'checkout session missing workspaceId/pack metadata' }

  const config = await getPricingConfig()
  const packDef = creditPacks(config).find(p => p.id === pack)
  if (!packDef) return { status: 'skipped', reason: `unknown pack "${pack}"` }

  // Florelis sells from the same Stripe account, which sends every event to both sites' webhooks.
  // A workspace unknown here is a Florelis purchase: throwing would answer 500 and make Stripe
  // retry it for days, then flag this endpoint as failing.
  const existing = await db.workspace.findUnique({ where: { id: workspaceId }, select: { id: true } })
  if (!existing) return { status: 'skipped', reason: `workspace ${workspaceId} not found` }

  const key = `pack:${session.id}`

  try {
    const total = await db.$transaction(async (tx) => {
      const updated = await tx.workspace.update({
        where: { id: workspaceId },
        // Incremented rather than computed-then-set so a concurrent spend can't be lost.
        data: {
          bonusCredits: { increment: packDef.credits },
          creditsExhaustedEmailSentAt: null,
          creditsExhaustedFollowupSentAt: null,
        },
        select: { monthlyCredits: true, bonusCredits: true },
      })
      await tx.creditTransaction.create({
        data: {
          workspaceId,
          delta: packDef.credits,
          balanceAfter: updated.monthlyCredits + updated.bonusCredits,
          reason: 'PACK_PURCHASE',
          bucket: 'bonus',
          fulfillmentKey: key,
          stripeInvoiceId: typeof session.payment_intent === 'string' ? session.payment_intent : session.id,
          notes: `Credit pack purchase: ${pack} (${packDef.credits} credits)`,
        },
      })
      return updated.monthlyCredits + updated.bonusCredits
    })

    return {
      status: 'fulfilled',
      workspaceId,
      creditsGranted: packDef.credits,
      totalCredits: total,
      userId: session.metadata?.userId,
      email: session.metadata?.email || null,
    }
  } catch (err) {
    if (!isUniqueViolation(err)) throw err
    const ws = await db.workspace.findUnique({
      where: { id: workspaceId },
      select: { monthlyCredits: true, bonusCredits: true },
    })
    return {
      status: 'already_fulfilled',
      workspaceId,
      creditsGranted: 0,
      totalCredits: (ws?.monthlyCredits ?? 0) + (ws?.bonusCredits ?? 0),
      userId: session.metadata?.userId,
      email: session.metadata?.email || null,
    }
  }
}

// Entry point for "this Checkout session is paid — make the account reflect it", whichever
// mode it was. Used by the webhook and by the post-checkout reconciliation. With a delayed
// payment method (SEPA debit) the session completes 'unpaid': it is skipped then, and granted on
// checkout.session.async_payment_succeeded, which calls this again once the money has arrived.
export async function fulfillCheckoutSession(session: Stripe.Checkout.Session): Promise<FulfillmentOutcome> {
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
    return { status: 'skipped', reason: `session ${session.id} is not paid (${session.payment_status})` }
  }

  if (session.mode === 'payment') return fulfillPackPurchase(session)

  if (session.mode === 'subscription') {
    const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
    if (!subId) return { status: 'skipped', reason: `subscription session ${session.id} has no subscription` }
    const subscription = await readSubscription(subId)
    // The session's own metadata is passed as a fallback so a subscription that somehow lost
    // its metadata still resolves to the right workspace instead of failing silently.
    return fulfillSubscription(subscription, { fallbackMetadata: session.metadata })
  }

  return { status: 'skipped', reason: `unsupported checkout mode "${session.mode}"` }
}
