import { NextRequest, NextResponse } from 'next/server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { getStripe, priceIdForPlan, priceIdForPack, type CreditPackId } from '@/lib/stripe'
import { withStripeCustomer } from '@/lib/stripe-customer'
import { getPricingConfig, activePromo } from '@/lib/pricing'
import { trackServerEvent } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { isEmailVerified } from '@/lib/auth-guards'
import { SITE_URL } from '@/lib/site-config'
import { findCreditCode, normalizeCreditCode } from '@/lib/credit-codes'
import { isBillingInterval, isSubscriptionPlan, isYearlyOnlyPlan, planOnSale } from '@/lib/billing-interval'

const CREDIT_PACKS: CreditPackId[] = ['pack1', 'pack2', 'pack3']

export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!(await isEmailVerified(session.user.id))) {
    return NextResponse.json(
      { error: 'email_not_verified', message: 'Vérifiez votre adresse e-mail pour souscrire à un abonnement.' },
      { status: 403 },
    )
  }

  const { plan, pack, workspaceId, code, interval: rawInterval, returnTo } = await req.json() as {
    plan?: string
    pack?: string
    workspaceId?: string
    /** 'year' for a yearly subscription (billing-interval.ts); anything else is monthly. */
    interval?: string
    /** An AutoStudio credit code (credit-codes.ts), for subscriptions only. */
    code?: string
    /** 'editor': started from the editor's payment window, which Stripe returns to. */
    returnTo?: string
  }

  if (!workspaceId || (!plan && !pack)) {
    return NextResponse.json({ error: 'workspaceId and either plan or pack are required' }, { status: 400 })
  }

  const member = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: session.user.id } },
    include: { workspace: true },
  })

  if (!member || !['OWNER', 'ADMIN'].includes(member.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Refused out loud rather than dropped, and before anything is created at Stripe: a customer
  // who typed a code must not pay while believing it applies.
  const creditCode = plan && normalizeCreditCode(code) ? findCreditCode(code, workspaceId) : null
  if (plan && normalizeCreditCode(code) && !creditCode) {
    return NextResponse.json({ error: 'Ce code est inconnu ou n’est plus valable.' }, { status: 400 })
  }
  const codeMeta: Record<string, string> = creditCode ? { creditCode: creditCode.code } : {}

  const analyticsIdentity = {
    userId: session.user.id,
    email: session.user.email ?? null,
    plan: member.workspace.plan,
    remainingCredits: member.workspace.monthlyCredits + member.workspace.bonusCredits,
    workspaceId,
  }

  const baseUrl = SITE_URL

  // Where Stripe sends the customer back: the editor when its payment window opened Checkout.
  // Only a fixed path ever goes into the URL, never anything the client sends as a URL.
  const origin = returnTo === 'editor' ? 'editor' as const : 'billing' as const
  const returnPath = origin === 'editor' ? '/app/editor' : '/app/billing'

  // Everything below can throw on a real misconfiguration (e.g. STRIPE_SECRET_KEY missing —
  // getStripe() throws synchronously) or a live Stripe API error. Previously uncaught, which
  // crashed this route with a non-JSON response — the client's res.json() would then throw its
  // own confusing parse error instead of anything a user could act on. Same class of bug as the
  // photo-upload one fixed earlier this session, just on the payment path instead.
  try {
    const stripe = getStripe()

    // Reuse an existing Stripe customer for this workspace, or create one on first checkout.
    const createCustomer = async () => {
      const customer = await stripe.customers.create({
        email: session.user.email ?? undefined,
        name: member.workspace.name,
        metadata: { workspaceId },
      })
      await db.workspace.update({ where: { id: workspaceId }, data: { stripeCustomerId: customer.id } })
      return customer.id
    }
    const storedCustomerId = member.workspace.stripeCustomerId

    if (plan) {
      if (!isSubscriptionPlan(plan)) {
        return NextResponse.json({ error: `Unknown plan: ${plan}` }, { status: 400 })
      }
      // A yearly request while the yearly Prices are not set up is refused rather than sold
      // monthly: the customer saw a yearly price and must not be charged another one. Mini is
      // yearly only: without an interval it is the year, never a month.
      const interval = isBillingInterval(rawInterval) ? rawInterval : isYearlyOnlyPlan(plan) ? 'year' : 'month'
      if (!planOnSale(plan, interval)) {
        return NextResponse.json({ error: 'Cette formule n’est pas disponible pour le moment.' }, { status: 400 })
      }

      // Auto-apply the active promo's Stripe Promotion Code when checking out for the plan it
      // targets — looked up by its human code (not a hardcoded Stripe ID) so admin edits to the
      // code in PricingConfig take effect immediately, no redeploy. Falls back to letting the
      // customer type any valid code by hand (allow_promotion_codes) if the promo isn't live for
      // this plan, or if the code string doesn't resolve to a real, active Stripe object — Stripe
      // rejects a session that requests both `discounts` and `allow_promotion_codes` together.
      const promo = activePromo(await getPricingConfig())
      let discounts: { promotion_code: string }[] | undefined
      if (promo && promo.plan === plan && interval === 'month') {
        const found = await stripe.promotionCodes.list({ code: promo.code, active: true, limit: 1 })
        if (found.data[0]) discounts = [{ promotion_code: found.data[0].id }]
      }

      const checkoutSession = await withStripeCustomer(storedCustomerId, createCustomer, customer => stripe.checkout.sessions.create({
        mode: 'subscription',
        customer,
        line_items: [{ price: priceIdForPlan(plan, interval), quantity: 1 }],
        ...(discounts ? { discounts } : { allow_promotion_codes: true }),
        // session_id lets the billing page look up the actual amount paid (via
        // /api/billing/checkout-session) to fire the Meta Purchase event with a real value —
        // same reason the credit-pack success_url below already includes it.
        success_url: `${baseUrl}${returnPath}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}${returnPath}?checkout=cancelled`,
        metadata: { workspaceId, plan, interval, userId: session.user.id, email: session.user.email ?? '', ...codeMeta },
        subscription_data: { metadata: { workspaceId, plan, interval, userId: session.user.id, email: session.user.email ?? '', ...codeMeta } },
      }))
      trackServerEvent(ANALYTICS_EVENTS.CHECKOUT_STARTED, { ...analyticsIdentity, kind: 'subscription', target: plan, interval, origin })
      return NextResponse.json({ url: checkoutSession.url })
    }

    if (!pack || !CREDIT_PACKS.includes(pack as CreditPackId)) {
      return NextResponse.json({ error: `Unknown pack: ${pack}` }, { status: 400 })
    }
    const checkoutSession = await withStripeCustomer(storedCustomerId, createCustomer, customer => stripe.checkout.sessions.create({
      mode: 'payment',
      customer,
      line_items: [{ price: priceIdForPack(pack as CreditPackId), quantity: 1 }],
      // session_id lets the billing page look up the actual amount paid (via
      // /api/billing/checkout-session) to fire the Meta Purchase event with a real value —
      // purely additive, doesn't change how the purchase itself is processed.
      success_url: `${baseUrl}${returnPath}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}${returnPath}?checkout=cancelled`,
      metadata: { workspaceId, pack, userId: session.user.id, email: session.user.email ?? '' },
    }))
    trackServerEvent(ANALYTICS_EVENTS.CHECKOUT_STARTED, { ...analyticsIdentity, kind: 'pack', target: pack, origin })
    return NextResponse.json({ url: checkoutSession.url })

  } catch (err) {
    console.error('[billing/checkout]', err instanceof Error ? err.message : err)
    return NextResponse.json(
      { error: 'Le paiement est temporairement indisponible. Réessayez dans un instant.' },
      { status: 500 },
    )
  }
}
