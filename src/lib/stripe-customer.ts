// Runs a Stripe call for a workspace's customer, creating the customer on the first checkout — and
// again when Stripe no longer knows the stored one. Customer ids belong to one Stripe account: on
// 2026-12-11 AutoStudio moved to a new account, where every id saved before answers "No such
// customer" and would fail that workspace's payments for good.

/** Stripe's answer for a customer id the account has never seen. */
export function isMissingCustomer(err: unknown): boolean {
  const e = err as { code?: unknown; param?: unknown } | null
  return e?.code === 'resource_missing' && e.param === 'customer'
}

/** `create` makes the customer and saves its id; `run` uses it. */
export async function withStripeCustomer<T>(stored: string | null, create: () => Promise<string>, run: (customerId: string) => Promise<T>): Promise<T> {
  if (!stored) return run(await create())
  try {
    return await run(stored)
  } catch (err) {
    if (!isMissingCustomer(err)) throw err
    console.warn('[stripe] stored customer unknown to this Stripe account, creating a new one:', stored)
    return run(await create())
  }
}
