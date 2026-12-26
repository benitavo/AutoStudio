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

let failed = 0
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`✓ ${name}`) } catch (err) { failed++; console.log(`✗ ${name}\n  ${err instanceof Error ? err.stack : err}`) }
}

async function main() {
  // Imported after the guard: db.ts opens its pool on the URL it finds at import time.
  const { db } = await import('../src/lib/db')
  const { provisionWorkspace } = await import('../src/lib/workspace')
  const { fulfillCheckoutSession, fulfillSubscription } = await import('../src/lib/fulfillment')
  const { getPricingConfig, creditPacks, monthlyCreditsForPlan } = await import('../src/lib/pricing')

  const stamp = Date.now()
  const user = await db.user.create({ data: { email: `check-fulfillment-${stamp}@autostudio.local`, name: 'Check fulfillment' } })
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
