// Offline check of the Stripe webhook route (src/app/api/webhooks/stripe) on the LOCAL database:
// signed events go through the real POST handler. Florelis sells from the same Stripe account, so
// its events arrive here too: they must be answered 200 and change nothing, while VirtuAuto's own
// purchases, endings and failed payments still do their work. No Stripe call: the only reads the
// route makes (subscriptions.retrieve) are answered from the objects below, any other is an error.
//
//   npm run check:stripe-webhook     (needs the local Postgres and .env.local, see scripts/local-db.ts)
import assert from 'node:assert/strict'
import type Stripe from 'stripe'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local', override: true, quiet: true })

const host = (() => { try { return new URL(process.env.DATABASE_URL ?? '').hostname } catch { return '' } })()
if (host !== 'localhost' && host !== '127.0.0.1') {
  console.error(`DATABASE_URL de .env.local doit viser cette machine (localhost), pas « ${host || 'rien'} ». Rien n'a été fait.`)
  process.exit(1)
}
// Never a real key, even if one is in the environment.
process.env.STRIPE_SECRET_KEY = 'sk_test_offline'
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_offline'
process.env.RESEND_API_KEY = ''

let failed = 0
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`✓ ${name}`) } catch (err) { failed++; console.log(`✗ ${name}\n  ${err instanceof Error ? err.message : err}`) }
}

async function main() {
  const { db } = await import('../src/lib/db')
  const { getStripe } = await import('../src/lib/stripe')
  const { provisionWorkspace } = await import('../src/lib/workspace')
  const { POST } = await import('../src/app/api/webhooks/stripe/route')
  const { NextRequest } = await import('next/server')

  const stripe = getStripe()
  const known = new Map<string, unknown>()
  const gone = `sub_gone_${Date.now()}`
  stripe.subscriptions.retrieve = (async (id: string) => {
    if (id === gone) throw Object.assign(new Error('No such subscription'), { code: 'resource_missing' })
    if (!known.has(id)) throw new Error(`lecture inattendue de l'abonnement ${id}`)
    return known.get(id)
  }) as unknown as typeof stripe.subscriptions.retrieve

  const send = async (type: string, object: unknown, secret = 'whsec_offline') => {
    const payload = JSON.stringify({ id: `evt_${Math.random()}`, object: 'event', type, data: { object } })
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret })
    const res = await POST(new NextRequest('http://localhost/api/webhooks/stripe', { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }))
    return res.status
  }

  const stamp = Date.now()
  const user = await db.user.create({ data: { email: `check-webhook-${stamp}@virtuauto.local`, name: 'Check webhook' } })
  const { workspaceId } = await provisionWorkspace(user.id, 'Garage du test')
  const foreignId = `florelis-${stamp}`
  const state = () => db.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { plan: true, monthlyCredits: true, bonusCredits: true, subscriptionStatus: true, stripeSubscriptionId: true },
  })
  // Without an email in the metadata: no receipt is prepared.
  const pack = (ws: string, id: string) => ({ id, object: 'checkout.session', mode: 'payment', payment_status: 'paid', amount_total: 900, metadata: { workspaceId: ws, pack: 'pack1', userId: user.id } })
  const subscription = (ws: string, id: string, status: Stripe.Subscription.Status = 'active') => {
    const s = {
      id, object: 'subscription', status, cancel_at_period_end: false, start_date: Math.floor(stamp / 1000), customer: 'cus_x',
      metadata: { workspaceId: ws, plan: 'PRO', userId: user.id },
      items: { data: [{ price: { id: 'price_x', unit_amount: 100, currency: 'eur' }, current_period_end: Math.floor(stamp / 1000) + 30 * 86400 }] },
    }
    known.set(id, s)
    return s
  }
  const invoice = (sub: string) => ({ id: `in_${sub}`, object: 'invoice', subscription: sub, amount_paid: 100, amount_due: 100, currency: 'eur', customer: 'cus_x', billing_reason: 'subscription_create' })

  try {
    await check('signature fausse : refusée (400)', async () => {
      assert.equal(await send('invoice.paid', {}, 'whsec_autre'), 400)
    })

    const foreign = subscription(foreignId, `sub_florelis_${stamp}`)
    const events: [string, unknown][] = [
      ['checkout.session.completed', pack(foreignId, `cs_florelis_${stamp}`)],
      ['checkout.session.async_payment_succeeded', pack(foreignId, `cs_florelis_${stamp}`)],
      ['customer.subscription.created', foreign],
      ['customer.subscription.updated', foreign],
      ['invoice.paid', invoice(foreign.id)],
      ['invoice.payment_failed', invoice(foreign.id)],
      ['customer.subscription.deleted', foreign],
    ]
    for (const [type, object] of events) {
      await check(`Florelis, ${type} : 200, rien ne change ici`, async () => {
        const before = await state()
        assert.equal(await send(type, object), 200)
        assert.deepEqual(await state(), before)
        assert.equal(await db.creditTransaction.count({ where: { workspaceId: foreignId } }), 0)
      })
    }

    await check('VirtuAuto, pack payé puis événement rejoué : crédité une seule fois', async () => {
      const before = await state()
      const session = pack(workspaceId, `cs_own_${stamp}`)
      assert.equal(await send('checkout.session.completed', session), 200)
      const once = await state()
      assert.ok(once.bonusCredits > before.bonusCredits)
      assert.equal(await send('checkout.session.completed', session), 200)
      assert.deepEqual(await state(), once)
    })
    const own = subscription(workspaceId, `sub_own_${stamp}`)
    await check('VirtuAuto, abonnement créé puis facture payée : formule et crédits posés une seule fois', async () => {
      assert.equal(await send('customer.subscription.created', own), 200)
      const once = await state()
      assert.equal(once.plan, 'PRO')
      assert.ok(once.monthlyCredits > 0)
      assert.equal(await send('invoice.paid', invoice(own.id)), 200)
      assert.deepEqual(await state(), once)
    })
    await check('VirtuAuto, renouvellement : crédits posés à la facture payée, pas avant', async () => {
      const spent = await db.workspace.update({ where: { id: workspaceId }, data: { monthlyCredits: 2 } })
      const renewed = { ...own, items: { data: [{ ...own.items.data[0], current_period_end: Math.floor(stamp / 1000) + 60 * 86400 }] } }
      known.set(own.id, { ...renewed, latest_invoice: { status: 'draft' } })
      assert.equal(await send('customer.subscription.updated', renewed), 200)
      assert.equal((await state()).monthlyCredits, spent.monthlyCredits)
      known.set(own.id, { ...renewed, latest_invoice: { status: 'paid' } })
      assert.equal(await send('invoice.paid', { ...invoice(own.id), billing_reason: 'subscription_cycle' }), 200)
      const after = await state()
      assert.ok(after.monthlyCredits > spent.monthlyCredits)
      assert.equal(await send('customer.subscription.updated', renewed), 200)
      assert.deepEqual(await state(), after)
    })
    await check('abonnement inconnu de Stripe : 200 (sinon Stripe relance pendant des jours), rien ne change', async () => {
      const before = await state()
      assert.equal(await send('invoice.paid', invoice(gone)), 200)
      assert.equal(await send('invoice.payment_failed', invoice(gone)), 200)
      assert.deepEqual(await state(), before)
    })
    await check('VirtuAuto, ancien abonnement remplacé qui se termine : la formule reste', async () => {
      const before = await state()
      assert.equal(await send('customer.subscription.deleted', subscription(workspaceId, `sub_old_${stamp}`, 'canceled')), 200)
      assert.deepEqual(await state(), before)
    })
    await check('VirtuAuto, paiement échoué : l’état est noté, la formule reste', async () => {
      subscription(workspaceId, own.id, 'past_due')
      assert.equal(await send('invoice.payment_failed', invoice(own.id)), 200)
      const after = await state()
      assert.equal(after.subscriptionStatus, 'past_due')
      assert.equal(after.plan, 'PRO')
    })
    await check('VirtuAuto, abonnement terminé : retour à l’offre gratuite, crédits achetés gardés', async () => {
      const before = await state()
      assert.equal(await send('customer.subscription.deleted', own), 200)
      const after = await state()
      assert.equal(after.plan, 'FREE')
      assert.equal(after.stripeSubscriptionId, null)
      assert.equal(after.bonusCredits, before.bonusCredits)
    })
  } finally {
    await db.workspace.delete({ where: { id: workspaceId } })
    await db.user.delete({ where: { id: user.id } })
    await db.$disconnect()
  }

  if (failed) { console.log(`\n${failed} échec(s)`); process.exit(1) }
  console.log('\nTout est bon.')
}

main().catch(err => { console.error(err); process.exit(1) })
