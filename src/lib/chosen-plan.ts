// The plan a visitor picked on the pricing page, kept in this browser until the account can pay.
const KEY = 'autostudio-chosen-plan'

/** The names of ?plan= on /signup (the pricing cards' links). */
export const PLAN_NAMES: Record<string, string> = { mini: 'Mini', essential: 'Essentiel', pro: 'Pro', business: 'Business' }

export function rememberChosenPlan(id: string | null) {
  try { if (id && PLAN_NAMES[id]) localStorage.setItem(KEY, id) } catch { /* storage unavailable: no reminder */ }
}

export function readChosenPlan(): string | null {
  try { return PLAN_NAMES[localStorage.getItem(KEY) ?? ''] ?? null } catch { return null }
}

export function forgetChosenPlan() {
  try { localStorage.removeItem(KEY) } catch { /* nothing kept */ }
}
