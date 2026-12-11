import Stripe from 'stripe'
import { priceEnvKey, type BillingInterval, type SubscriptionPlanId } from './billing-interval'

let cachedStripe: Stripe | null = null

// Lazily constructed so builds/tests that never touch billing don't require STRIPE_SECRET_KEY.
export function getStripe(): Stripe {
  if (cachedStripe) return cachedStripe
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set')
  cachedStripe = new Stripe(key)
  return cachedStripe
}

export type SubscriptionPlan = SubscriptionPlanId
export type CreditPackId = 'pack1' | 'pack2' | 'pack3'

// Maps our internal plan/pack identifiers to Stripe Price IDs. Kept in one place so a plan
// rename or a new Stripe price never has to be hunted down across checkout/webhook code.
// Each plan has a monthly Price and a yearly one; Mini has the yearly one only.
export function priceIdForPlan(plan: SubscriptionPlan, interval: BillingInterval = 'month'): string {
  const key = priceEnvKey(plan, interval)
  const id = process.env[key]
  if (!id) throw new Error(`${key} is not set`)
  return id
}

const PACK_ENV_KEY: Record<CreditPackId, string> = {
  pack1: 'STRIPE_PRICE_PACK_50',
  pack2: 'STRIPE_PRICE_PACK_150',
  pack3: 'STRIPE_PRICE_PACK_400',
}

export function priceIdForPack(pack: CreditPackId): string {
  const key = PACK_ENV_KEY[pack]
  const id = process.env[key]
  if (!id) throw new Error(`${key} is not set`)
  return id
}
