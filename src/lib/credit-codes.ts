// Codes that raise a new subscription's FIRST month of credits. They are AutoStudio codes, not Stripe Promotion Codes, for two reasons:
//   - a Stripe code must carry a price discount, and these change credits, not the price;
//   - while a price promo is live on a plan (PricingConfig.promo*), checkout applies it
//     automatically, and Stripe then refuses to let the customer type any other code.
// So the customer enters the code on /app/billing, checkout carries it in the subscription's
// metadata (`creditCode`), and fulfilment adds the difference to the first period only.
//
// A code can be tied to one workspace, so a personal code that gets forwarded is useless to
// anyone else. The extra credits go into the monthly bucket: they expire with the first month,
// and the next renewal resets to the plan's normal allotment (the MONTHLY_RESET ledger line
// keeps the plan's figure, so the "keep your deal" floor in pricing.ts never sees the bonus).

import { firstPeriodTotal } from './credit-code-total'

export interface CreditCode {
  /** What the customer types, compared case-insensitively. */
  code: string
  /** Total monthly credits for the first billing period (never lowers a bigger allotment). */
  firstPeriodCredits?: number
  /** Or: the plan's allotment times this for the first period ("twice the credits"), whatever plan is chosen. */
  firstPeriodMultiplier?: number
  /** Only this workspace may use it; omit for a code anyone may use. */
  workspaceId?: string
  /** ISO date after which the code is refused at checkout. */
  expiresAt?: string
  /** Why the code exists, for whoever reads the ledger later. */
  note: string
}

// None yet. Example, twice the credits of any plan the first month, until the end of January:
//   { code: 'CREDITDOUBLE', firstPeriodMultiplier: 2, expiresAt: '2027-01-31T23:59:59Z', note: 'Offered to …' }
const CREDIT_CODES: CreditCode[] = []

export function normalizeCreditCode(raw: string | null | undefined): string {
  return (raw ?? '').trim().toUpperCase()
}

/** The code if this workspace may use it now, otherwise null. */
export function findCreditCode(
  raw: string | null | undefined,
  workspaceId: string,
  now: Date = new Date(),
): CreditCode | null {
  const wanted = normalizeCreditCode(raw)
  if (!wanted) return null
  const found = CREDIT_CODES.find(c => c.code === wanted)
  if (!found) return null
  if (found.workspaceId && found.workspaceId !== workspaceId) return null
  if (found.expiresAt && new Date(found.expiresAt).getTime() < now.getTime()) return null
  return found
}

/** Credits to add on top of the plan's allotment for the first period (0 when the plan already gives as much). */
export function firstPeriodExtra(code: CreditCode, planCredits: number): number {
  return firstPeriodTotal(code, planCredits) - planCredits
}
