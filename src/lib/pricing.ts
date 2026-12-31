// Single source of truth for every pricing number in the app. Nothing outside this file
// (and the admin page that edits the underlying rows) should ever hardcode a credit cost,
// a plan's monthly credit allotment, or a price — read it from here instead.
import { db } from './db'
import type { PricingConfig, AiFeature, Plan } from '@/generated/prisma/client'
import { DEFAULT_AI_FEATURES } from './ai-features'
import { intervalFromPeriodKey, periodCredits, periodKeySuffix, type BillingInterval } from './billing-interval'

let cachedConfig: PricingConfig | null = null
let cachedAt = 0
const CACHE_TTL_MS = 15_000 // short TTL: keeps DB load low but lets admin edits take effect quickly

export async function getPricingConfig(): Promise<PricingConfig> {
  const now = Date.now()
  if (cachedConfig && now - cachedAt < CACHE_TTL_MS) return cachedConfig

  const config = await db.pricingConfig.upsert({
    where: { id: 'global' },
    create: { id: 'global' },
    update: {},
  })
  cachedConfig = config
  cachedAt = now
  return config
}

// Call after any admin write to PricingConfig so the new values are visible immediately.
export function invalidatePricingCache() {
  cachedConfig = null
}

// Creates any missing default AiFeature row once per process. Without these rows every charged
// route fails with "Unknown AI feature", and nothing in a fresh deploy created them before.
// skipDuplicates leaves rows an admin already edited untouched.
let defaultFeaturesReady: Promise<void> | null = null
function ensureDefaultAiFeatures(): Promise<void> {
  defaultFeaturesReady ??= db.aiFeature
    .createMany({ data: DEFAULT_AI_FEATURES.map(f => ({ ...f, enabled: true })), skipDuplicates: true })
    .then(() => undefined)
    .catch(err => {
      defaultFeaturesReady = null
      throw err
    })
  return defaultFeaturesReady
}

export async function getAiFeature(key: string): Promise<AiFeature | null> {
  await ensureDefaultAiFeatures()
  return db.aiFeature.findUnique({ where: { key } })
}

export async function listAiFeatures(): Promise<AiFeature[]> {
  await ensureDefaultAiFeatures()
  return db.aiFeature.findMany({ orderBy: { key: 'asc' } })
}

// Recurring allotment of a plan, reset by the Stripe renewal webhook. FREE has none: its trial
// credits (trialCredits below) are granted once, at sign-up, and never come back, so a dealer
// whose subscription ends keeps the credits he bought and nothing more (Benoit, 2026-12-31:
// 10 credits once, enough for a few renders and a presentation video, instead of 3 a month).
export function monthlyCreditsForPlan(config: PricingConfig, plan: Plan): number {
  switch (plan) {
    case 'FREE':
      return 0
    case 'MINI':
      return config.miniCredits // granted twelve at a time: Mini is yearly only
    case 'ESSENTIAL':
      return config.essentialCredits
    case 'PRO':
      return config.proCredits
    case 'BUSINESS':
      return config.businessCredits
    case 'ENTERPRISE':
      return config.businessCredits // custom tier: real allotment is set per-workspace by an admin
  }
}

// The credits a new account receives, once (PricingConfig.freeCredits).
export function trialCredits(config: PricingConfig): number {
  return config.freeCredits
}

// What one Stripe subscription receives each billing period: the plan's monthly allotment, or
// twelve of them for a yearly subscription (billing-interval.ts). Lowering a plan's allotment in
// PricingConfig only applies to subscriptions that start afterwards: customers keep the deal they
// signed up for. The ledger already records every period granted to a subscription (the
// fulfilment key is "sub:<subId>:<periodEnd>:<plan>", plus ":year" for a yearly one), so the last
// grant on this subscription, plan and interval is the floor, with no per-customer column to
// backfill. A raise still reaches everyone.
export async function creditsForSubscriptionPeriod(
  config: PricingConfig,
  params: { workspaceId: string; subscriptionId: string; plan: Plan; interval: BillingInterval },
): Promise<number> {
  const current = periodCredits(monthlyCreditsForPlan(config, params.plan), params.interval)
  const lastGrant = await db.creditTransaction.findFirst({
    where: {
      workspaceId: params.workspaceId,
      reason: 'MONTHLY_RESET',
      fulfillmentKey: { startsWith: `sub:${params.subscriptionId}:`, endsWith: periodKeySuffix(params.plan, params.interval) },
    },
    orderBy: { createdAt: 'desc' },
    select: { delta: true },
  })
  return Math.max(current, lastGrant?.delta ?? 0)
}

// Whether a subscription is billed monthly or yearly, read from its last granted period. The
// ledger, not Stripe, so the account page needs no Stripe call; a subscription not granted yet
// (payment pending) reads as monthly until its first period lands.
export async function subscriptionInterval(workspaceId: string, subscriptionId: string): Promise<BillingInterval> {
  const last = await db.creditTransaction.findFirst({
    where: { workspaceId, reason: 'MONTHLY_RESET', fulfillmentKey: { startsWith: `sub:${subscriptionId}:` } },
    orderBy: { createdAt: 'desc' },
    select: { fulfillmentKey: true },
  })
  return intervalFromPeriodKey(last?.fulfillmentKey)
}

export function priceForPlan(config: PricingConfig, plan: Plan): number {
  switch (plan) {
    case 'FREE':
      return 0
    case 'MINI':
      // No monthly price: its year spread over twelve months, what the cards show.
      return Math.round((config.miniYearlyPrice / 12) * 100) / 100
    case 'ESSENTIAL':
      return config.essentialPrice
    case 'PRO':
      return config.proPrice
    case 'BUSINESS':
      return config.businessPrice
    case 'ENTERPRISE':
      return config.businessPrice
  }
}

// A whole year of a plan, in euros (PricingConfig). Null for a plan sold monthly only.
export function yearlyPriceForPlan(config: PricingConfig, plan: Plan): number | null {
  switch (plan) {
    case 'MINI':
      return config.miniYearlyPrice
    case 'ESSENTIAL':
      return config.essentialYearlyPrice
    case 'PRO':
      return config.proYearlyPrice
    case 'BUSINESS':
      return config.businessYearlyPrice
    default:
      return null
  }
}

export interface CreditPack {
  id: 'pack1' | 'pack2' | 'pack3'
  credits: number
  price: number
}

export function creditPacks(config: PricingConfig): CreditPack[] {
  return [
    { id: 'pack1', credits: config.pack1Credits, price: config.pack1Price },
    { id: 'pack2', credits: config.pack2Credits, price: config.pack2Price },
    { id: 'pack3', credits: config.pack3Credits, price: config.pack3Price },
  ]
}

export interface ActivePromo {
  label: string
  plan: string
  originalPrice: number
  discountedPrice: number
  code: string
  endDate: string // ISO date, for display ("jusqu'au ...") — not used for the active check itself
}

// The single place that decides whether the promo is actually live right now — reused by the
// public pricing API (banner, pricing cards) and the checkout route (auto-applying the Stripe
// code), so none of them can drift out of sync with each other about whether it's still on.
// Toggling promoEnabled off (or letting promoEndDate pass) turns it off everywhere at once,
// no redeploy needed.
export function activePromo(config: PricingConfig): ActivePromo | null {
  if (!config.promoEnabled) return null
  if (!config.promoPlan || config.promoDiscountedPrice == null || !config.promoCode || !config.promoLabel) return null
  if (config.promoEndDate && config.promoEndDate.getTime() < Date.now()) return null

  const originalPrice = config.promoPlan === 'ESSENTIAL' ? config.essentialPrice
    : config.promoPlan === 'PRO' ? config.proPrice
    : config.promoPlan === 'BUSINESS' ? config.businessPrice
    : null
  if (originalPrice == null) return null

  return {
    label: config.promoLabel,
    plan: config.promoPlan,
    originalPrice,
    discountedPrice: config.promoDiscountedPrice,
    code: config.promoCode,
    endDate: config.promoEndDate?.toISOString() ?? '',
  }
}
