// Offline check of the paid-credit path (src/lib/fulfillment.ts) on the LOCAL database: a credit
// pack and a subscription period are granted once, and a replay of the same Stripe event (webhook
// and post-checkout page racing) grants nothing more. No Stripe call, no network: the sessions
// and subscriptions below are the shapes Stripe sends, built by hand.
//
//   npm run check:fulfillment     (needs the local Postgres and .env.local, see scripts/local-db.ts)
//
// It creates a throwaway account, checks, and deletes it. It refuses any database that is not
// on this machine, like scripts/local-db.ts.
import assert from 'node:assert/strict'
import type Stripe from 'stripe'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local', override: true, quiet: true })

const host = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? '').hostname
  } catch {
    return ''
  }
})()
if (host !== 'localhost' && host !== '127.0.0.1') {
  console.error(`DATABASE_URL de .env.local doit viser cette machine (localhost), pas « ${host || 'rien'} ». Rien n'a été fait.`)
  process.exit(1)
}

// Never a real key, even if one is in the environment: every read of Stripe is answered below.
process.env.STRIPE_SECRET_KEY = 'sk_test_offline'

let failed = 0
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`✓ ${name}`) } catch (err) { failed++; console.log(`✗ ${name}\n  ${err instanceof Error ? err.stack : err}`) }
}

async function main() {
  // Imported after the guard: db.ts opens its pool on the URL it finds at import time.
  const { db } = await import('../src/lib/db')
  const { provisionWorkspace } = await import('../src/lib/workspace')
  const { fulfillCheckoutSession, fulfillSubscription } = await import('../src/lib/fulfillment')
  const { getStripe } = await import('../src/lib/stripe')
  const { getPricingConfig, creditPacks, monthlyCreditsForPlan } = await import('../src/lib/pricing')

  const stamp = Date.now()
  const user = await db.user.create({ data: { email: `check-fulfillment-${stamp}@virtuauto.local`, name: 'Check fulfillment' } })
  const { workspaceId } = await provisionWorkspace(user.id, 'Garage du test')
  const balance = async () => {
    const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { monthlyCredits: true, bonusCredits: true, plan: true } })
    return ws
  }
  const ledgerRows = () => db.creditTransaction.count({ where: { workspaceId, fulfillmentKey: { not: null } } })

  try {
    const config = await getPricingConfig()
    const pack = creditPacks(config)[0]
    const session = {
      id: `cs_test_pack_${stamp}`,
      mode: 'payment',
      payment_status: 'paid',
      payment_intent: `pi_test_${stamp}`,
      metadata: { workspaceId, pack: pack.id, userId: user.id, email: user.email },
    } as unknown as Stripe.Checkout.Session

    await check(`pack: ${pack.credits} crédits ajoutés aux crédits achetés, une seule fois`, async () => {
      const before = await balance()
      const first = await fulfillCheckoutSession(session)
      assert.equal(first.status, 'fulfilled')
      assert.equal(first.creditsGranted, pack.credits)
      const second = await fulfillCheckoutSession(session)
      assert.equal(second.status, 'already_fulfilled')
      assert.equal(second.creditsGranted, 0)
      const after = await balance()
      assert.equal(after.bonusCredits, before.bonusCredits + pack.credits)
      assert.equal(after.monthlyCredits, before.monthlyCredits)
      assert.equal(await ledgerRows(), 1)
    })

    await check('pack: deux confirmations simultanées (webhook et retour de paiement) n’en accordent qu’une', async () => {
      const racing = { ...session, id: `cs_test_race_${stamp}` } as Stripe.Checkout.Session
      const before = await balance()
      const outcomes = await Promise.all([fulfillCheckoutSession(racing), fulfillCheckoutSession(racing)])
      assert.deepEqual(outcomes.map(o => o.status).sort(), ['already_fulfilled', 'fulfilled'])
      const after = await balance()
      assert.equal(after.bonusCredits, before.bonusCredits + pack.credits)
    })

    await check('pack: une session non payée n’accorde rien', async () => {
      const before = await balance()
      const unpaid = { ...session, id: `cs_test_unpaid_${stamp}`, payment_status: 'unpaid' } as Stripe.Checkout.Session
      assert.equal((await fulfillCheckoutSession(unpaid)).status, 'skipped')
      assert.deepEqual(await balance(), before)
    })

    await check('pack: un achat fait sur Florelis (même compte Stripe, compte client inconnu ici) est ignoré sans erreur', async () => {
      const foreign = { ...session, id: `cs_test_foreign_${stamp}`, metadata: { ...session.metadata, workspaceId: `inconnu-${stamp}` } } as Stripe.Checkout.Session
      assert.equal((await fulfillCheckoutSession(foreign)).status, 'skipped')
    })

    const periodEnd = Math.floor(Date.now() / 1000) + 30 * 24 * 3600
    const subscription = (status: string, plan: string) => ({
      id: `sub_test_${stamp}`,
      status,
      cancel_at_period_end: false,
      metadata: { workspaceId, plan, userId: user.id },
      items: { data: [{ price: { id: 'price_not_configured' }, current_period_end: periodEnd }] },
    }) as unknown as Stripe.Subscription

    await check('abonnement Pro : plan activé et crédits du mois posés une seule fois', async () => {
      const expected = monthlyCreditsForPlan(config, 'PRO')
      const first = await fulfillSubscription(subscription('active', 'PRO'))
      assert.equal(first.status, 'fulfilled')
      const second = await fulfillSubscription(subscription('active', 'PRO'))
      assert.equal(second.status, 'already_fulfilled')
      const after = await balance()
      assert.equal(after.plan, 'PRO')
      assert.equal(after.monthlyCredits, expected)
    })

    await check('abonnement impayé (past_due) : aucun crédit accordé', async () => {
      const before = await balance()
      // A failed renewal of the same subscription: past_due happens there. Another id would take
      // the plan-change path, which reads the older subscription from Stripe (no network here).
      const outcome = await fulfillSubscription(subscription('past_due', 'BUSINESS'))
      assert.equal(outcome.status, 'skipped')
      assert.equal((await balance()).monthlyCredits, before.monthlyCredits)
    })

    // A renewal: Stripe says « active » about an hour before it charges the card, so only the latest
    // invoice tells whether the new period is paid.
    const renewal = (periods: number, latest_invoice?: unknown, change: object = {}) => ({
      ...subscription('active', 'PRO'),
      latest_invoice,
      items: { data: [{ price: { id: 'price_not_configured' }, current_period_end: periodEnd + periods * 30 * 86400 }] },
      ...change,
    }) as unknown as Stripe.Subscription
    const allotment = monthlyCreditsForPlan(config, 'PRO')
    const spendTo = (monthlyCredits: number) => db.workspace.update({ where: { id: workspaceId }, data: { monthlyCredits } })

    await check('renouvellement : aucun crédit tant que la facture n’est pas payée, puis une seule fois', async () => {
      await spendTo(3)
      for (const status of ['draft', 'open', 'uncollectible', 'void']) {
        assert.equal((await fulfillSubscription(renewal(1, { status }))).status, 'skipped', status)
        assert.equal((await balance()).monthlyCredits, 3, status)
      }
      const paid = await fulfillSubscription(renewal(1, { status: 'paid' }))
      assert.equal(paid.status, 'fulfilled')
      assert.equal(paid.firstPeriod, false)
      assert.equal((await balance()).monthlyCredits, allotment)
      assert.equal((await fulfillSubscription(renewal(1, { status: 'paid' }))).status, 'already_fulfilled')
    })

    await check('renouvellement : une facture donnée par son seul numéro est lue chez Stripe', async () => {
      await spendTo(3)
      let status = 'open'
      const invoices = getStripe().invoices
      const retrieve = invoices.retrieve
      invoices.retrieve = (async () => ({ status })) as unknown as typeof invoices.retrieve
      try {
        assert.equal((await fulfillSubscription(renewal(2, 'in_test'))).status, 'skipped')
        assert.equal((await balance()).monthlyCredits, 3)
        status = 'paid'
        assert.equal((await fulfillSubscription(renewal(2, 'in_test'))).status, 'fulfilled')
      } finally {
        invoices.retrieve = retrieve
      }
      assert.equal((await balance()).monthlyCredits, allotment)
    })

    const granted: [string, Stripe.Subscription][] = [
      ['code à 100 % (facture payée à 0 €)', renewal(3, { status: 'paid', amount_paid: 0 })],
      ['essai (facture encore ouverte)', renewal(4, { status: 'open' }, { status: 'trialing' })],
      ['facture absente', renewal(5, null)],
    ]
    for (const [name, sub] of granted) {
      await check(`${name} : crédits accordés`, async () => {
        await spendTo(3)
        assert.equal((await fulfillSubscription(sub)).status, 'fulfilled')
        assert.equal((await balance()).monthlyCredits, allotment)
      })
    }

    await check('changement de formule : l’ancien abonnement reste jusqu’au paiement du nouveau, puis s’arrête', async () => {
      const current = `sub_test_${stamp}`
      const next = `sub_next_${stamp}`
      const subscriptions = getStripe().subscriptions
      const { retrieve, cancel } = subscriptions
      const cancelled: string[] = []
      subscriptions.retrieve = (async () => renewal(5, null, { start_date: 1 })) as unknown as typeof subscriptions.retrieve
      subscriptions.cancel = (async (id: string) => { cancelled.push(id) }) as unknown as typeof subscriptions.cancel
      const change = { id: next, start_date: 2, metadata: { workspaceId, plan: 'BUSINESS', userId: user.id } }
      const attached = async () => {
        const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } })
        return [ws.stripeSubscriptionId, ws.plan]
      }
      try {
        assert.equal((await fulfillSubscription(renewal(6, { status: 'open' }, change))).status, 'skipped')
        assert.deepEqual(await attached(), [current, 'PRO'])
        assert.deepEqual(cancelled, [])
        assert.equal((await fulfillSubscription(renewal(6, { status: 'paid' }, change))).status, 'fulfilled')
        assert.deepEqual(await attached(), [next, 'BUSINESS'])
        assert.deepEqual(cancelled, [current])
      } finally {
        Object.assign(subscriptions, { retrieve, cancel })
      }
    })

    // The state an ended subscription leaves (webhooks/stripe, deleted): back on the free plan.
    const backToFree = () => db.workspace.update({
      where: { id: workspaceId },
      data: { plan: 'FREE', subscriptionStatus: 'canceled', stripeSubscriptionId: null },
    })
    for (const status of ['canceled', 'incomplete_expired', 'incomplete']) {
      await check(`abonnement « ${status} » rejoué (ancienne page de paiement rouverte) : le compte reste gratuit`, async () => {
        await backToFree()
        const outcome = await fulfillSubscription(subscription(status, 'PRO'))
        assert.equal(outcome.status, 'skipped')
        const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } })
        assert.equal(ws.plan, 'FREE')
        assert.equal(ws.stripeSubscriptionId, null)
      })
    }
  } finally {
    // The workspace's rows (members, credit ledger) go with it (onDelete: Cascade).
    await db.workspace.delete({ where: { id: workspaceId } })
    await db.user.delete({ where: { id: user.id } })
    await db.$disconnect()
  }

  if (failed) {
    console.log(`\n${failed} échec(s)`)
    process.exit(1)
  }
  console.log('\nTout est bon.')
}

main().catch(err => { console.error(err); process.exit(1) })
