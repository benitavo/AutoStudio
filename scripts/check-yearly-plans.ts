// Offline checks for yearly subscriptions (src/lib/billing-interval.ts, plan-price.ts): the gate,
// the period keys every grant relies on, and the figures the cards show. No network, no database.
import assert from 'node:assert/strict'
import {
  intervalFromPeriodKey, isBillingInterval, isSubscriptionPlan, leavesPaidYear, miniPlanEnabled, periodCredits,
  planOnSale, priceEnvKey, replacedSubscriptionStop, sellsInterval, subscriptionPeriodKey, yearlyPlansEnabled, yearlySaving,
} from '../src/lib/billing-interval'
import { carsFor, creditsText, plansFor, pricePerCar, shownPrice, yearlyPercent } from '../src/lib/plan-price'
import { makeTr } from '../src/i18n/tr-core'

const YEARLY_ENV = { STRIPE_PRICE_ESSENTIAL_YEARLY: 'p1', STRIPE_PRICE_PRO_YEARLY: 'p2', STRIPE_PRICE_BUSINESS_YEARLY: 'p3' }

// The gate: all three yearly Prices or none.
assert.equal(yearlyPlansEnabled({}), false)
assert.equal(yearlyPlansEnabled({ STRIPE_PRICE_ESSENTIAL_YEARLY: 'p1', STRIPE_PRICE_PRO_YEARLY: 'p2' }), false)
assert.equal(yearlyPlansEnabled(YEARLY_ENV), true)
assert.equal(priceEnvKey('PRO', 'month'), 'STRIPE_PRICE_PRO')
assert.equal(priceEnvKey('PRO', 'year'), 'STRIPE_PRICE_PRO_YEARLY')
assert.equal(isBillingInterval('year'), true)
assert.equal(isBillingInterval('yearly'), false)

// Monthly keys keep the shape of every grant already in the ledger; yearly ones stay apart.
assert.equal(subscriptionPeriodKey('sub_1', 1767225600, 'ESSENTIAL', 'month'), 'sub:sub_1:1767225600:ESSENTIAL')
assert.equal(subscriptionPeriodKey('sub_1', 1767225600, 'ESSENTIAL', 'year'), 'sub:sub_1:1767225600:ESSENTIAL:year')
assert.equal(intervalFromPeriodKey('sub:s:1:PRO:year'), 'year')
assert.equal(intervalFromPeriodKey('sub:s:1:PRO'), 'month')
assert.equal(intervalFromPeriodKey(null), 'month')
assert.equal(periodCredits(100, 'month'), 100)
assert.equal(periodCredits(100, 'year'), 1200)

// Mini: yearly only, and only beside the other yearly plans.
assert.equal(isSubscriptionPlan('MINI'), true)
assert.equal(isSubscriptionPlan('FREE'), false)
assert.equal(sellsInterval('MINI', 'month'), false)
assert.equal(miniPlanEnabled(YEARLY_ENV), false)
assert.equal(miniPlanEnabled({ STRIPE_PRICE_MINI_YEARLY: 'p0' }), false)
assert.equal(miniPlanEnabled({ ...YEARLY_ENV, STRIPE_PRICE_MINI_YEARLY: 'p0' }), true)
assert.equal(planOnSale('MINI', 'year', YEARLY_ENV), false)
assert.equal(planOnSale('PRO', 'month', {}), true)
assert.equal(planOnSale('PRO', 'year', {}), false)

// The figures on the cards (PricingConfig defaults).
assert.deepEqual(yearlySaving(39, 276), { perMonth: 23, saving: 192, percent: 41 })
const essential = { id: 'ESSENTIAL', price: 39, credits: 100, yearlyPrice: 276 }
const pro = { id: 'PRO', price: 99, credits: 300, yearlyPrice: 708 }
const business = { id: 'BUSINESS', price: 199, credits: 700, yearlyPrice: 1428 }
const mini = { id: 'MINI', price: 10, credits: 30, yearlyPrice: 120, yearlyOnly: true }
const free = { id: 'FREE', price: 0, credits: 3 }
const all = [free, mini, essential, pro, business]
assert.equal(yearlyPercent(all), 40, 'the badge promises the smallest discount')
assert.equal(yearlyPercent([free]), 0)
assert.deepEqual(shownPrice(essential, 'year'), { perMonth: 23, before: 39, billedYearly: 276, credits: 1200, interval: 'year' })
assert.deepEqual(shownPrice(essential, 'month'), { perMonth: 39, credits: 100, interval: 'month' })
assert.equal(shownPrice(mini, 'year').before, undefined, 'Mini has no monthly price to strike out')
assert.equal(shownPrice(free, 'year').interval, 'month', 'the free plan stays monthly')
assert.deepEqual(plansFor(all, 'month').map(p => p.id), ['FREE', 'ESSENTIAL', 'PRO', 'BUSINESS'])
assert.equal(creditsText(shownPrice(essential, 'month'), makeTr('fr', {})), '100 crédits / mois')

// The price per car (5 photos), on the figures sold on 29/12/2026.
assert.equal(pricePerCar({ price: 39, credits: 50 }, 1), 3.9)
assert.equal(pricePerCar({ price: 23, credits: 50 }, 1), 2.3)
assert.equal(pricePerCar({ price: 10, credits: 15 }, 1), 3.33)
assert.equal(pricePerCar({ price: 39, credits: 50 }, 2), 7.8, 'a dearer render makes a dearer car')
assert.equal(pricePerCar(free, 1), 0)
assert.equal(carsFor(50, 1), 10)
assert.equal(carsFor(3, 1), 0, 'the free plan never claims a whole car')
assert.equal(carsFor(115, 2), 11)

// A plan change: unused days credited on leaving a paid month, never on leaving a year.
assert.deepEqual(replacedSubscriptionStop('month', 'active'), { prorate: true, invoice_now: true })
assert.deepEqual(replacedSubscriptionStop('year', 'active'), { prorate: false, invoice_now: false })
assert.deepEqual(replacedSubscriptionStop('month', 'past_due'), { prorate: false, invoice_now: false })
const NOW = new Date(1767225600 * 1000)
assert.equal(leavesPaidYear('sub:old:1777225600:BUSINESS:year', 'new', NOW), true)
assert.equal(leavesPaidYear('sub:old:1777225600:BUSINESS:year', 'old', NOW), false)
assert.equal(leavesPaidYear('sub:old:1757225600:BUSINESS:year', 'new', NOW), false)

console.log('check-yearly-plans: OK')
