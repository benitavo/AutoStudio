// What the editor does when Stripe sends the customer back (?checkout=success&session_id=…).
// Browser-only.
import { trackEvent } from '@/lib/meta'

export interface FulfillAnswer {
  status: 'fulfilled' | 'already_fulfilled' | 'skipped'
  plan: string | null
  monthlyCredits: number
  bonusCredits: number
}

/**
 * The safety net (/api/billing/fulfill): the session reconciled with Stripe directly, by the same
 * idempotent fulfilment as the webhook. Null when the call failed: the webhook may still land.
 */
export async function reconcileCheckout(sessionId: string): Promise<FulfillAnswer | null> {
  try {
    const res = await fetch('/api/billing/fulfill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
    return res.ok ? ((await res.json()) as FulfillAnswer) : null
  } catch {
    return null
  }
}

/** Meta's Purchase event with the real amount, once per session however often the page reloads. */
export async function trackPurchase(sessionId: string): Promise<void> {
  const key = `meta_purchase_tracked_${sessionId}`
  try {
    if (window.sessionStorage.getItem(key)) return
    const d = await fetch(`/api/billing/checkout-session?session_id=${encodeURIComponent(sessionId)}`).then(r => r.json())
    if (!d.paid) return
    window.sessionStorage.setItem(key, '1')
    trackEvent('Purchase', { eventId: sessionId, value: d.value, currency: d.currency ?? 'EUR', email: d.email ?? undefined })
  } catch { /* tracking never gets in the customer's way */ }
}
