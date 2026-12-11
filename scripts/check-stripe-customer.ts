// Offline check of src/lib/stripe-customer.ts: the customer is created once, and created again only
// when Stripe does not know the stored one. No network, no database.
//   npx tsx scripts/check-stripe-customer.ts
import assert from 'node:assert/strict'
import { withStripeCustomer } from '../src/lib/stripe-customer'

async function main() {
  let created = 0
  const create = async () => `cus_new${++created}`
  const used: string[] = []
  const missing = Object.assign(new Error("No such customer: 'cus_old'"), { code: 'resource_missing', param: 'customer' })
  const run = async (id: string) => { used.push(id); if (id === 'cus_old') throw missing; return id }

  assert.equal(await withStripeCustomer(null, create, run), 'cus_new1')
  assert.equal(await withStripeCustomer('cus_ok', create, run), 'cus_ok')
  assert.equal(created, 1)
  // The id of another Stripe account: replaced, and the call made again.
  assert.equal(await withStripeCustomer('cus_old', create, run), 'cus_new2')
  assert.deepEqual(used, ['cus_new1', 'cus_ok', 'cus_old', 'cus_new2'])

  // Any other refusal goes through: a missing price is not cured by a new customer.
  const price = Object.assign(new Error('No such price'), { code: 'resource_missing', param: 'line_items[0][price]' })
  await assert.rejects(withStripeCustomer('cus_ok', create, async () => { throw price }), price)
  assert.equal(created, 2)
  console.log('check-stripe-customer: OK')
}

main().catch(err => { console.error(err); process.exit(1) })
