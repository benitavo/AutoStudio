import { isBillingInterval, type BillingInterval } from './billing-interval'

// The plan a visitor picked on the pricing page, kept in this browser until the account can pay.
const KEY = 'virtuauto-chosen-plan'
// Beside the plan, and not in the same value: the plans remembered before it existed stay readable.
const INTERVAL_KEY = 'virtuauto-chosen-interval'

/** The names of ?plan= on /signup (the pricing cards' links). */
export const PLAN_NAMES: Record<string, string> = { mini: 'Mini', essential: 'Essentiel', pro: 'Pro', business: 'Business' }

/** `interval`: the ?interval= of the same link, month or year. */
export function rememberChosenPlan(id: string | null, interval?: string | null) {
  try {
    if (!id || !PLAN_NAMES[id]) return
    localStorage.setItem(KEY, id)
    if (isBillingInterval(interval)) localStorage.setItem(INTERVAL_KEY, interval)
    else localStorage.removeItem(INTERVAL_KEY)
  } catch { /* storage unavailable: no reminder */ }
}

export function readChosenPlan(): string | null {
  try { return PLAN_NAMES[localStorage.getItem(KEY) ?? ''] ?? null } catch { return null }
}

/** Monthly or yearly, as picked with the plan; null when the visitor did not say. */
export function chosenInterval(): BillingInterval | null {
  try {
    const value = readChosenPlan() && localStorage.getItem(INTERVAL_KEY)
    return isBillingInterval(value) ? value : null
  } catch { return null }
}

export function forgetChosenPlan() {
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem(INTERVAL_KEY)
  } catch { /* nothing kept */ }
}
