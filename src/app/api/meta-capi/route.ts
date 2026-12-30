import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { CONSENT_COOKIE_NAME, parseConsentCookie } from '@/lib/consent'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { checkRateLimit, clientIp, HOUR } from '@/lib/rate-limit'
import { getStripe } from '@/lib/stripe'

// Bump periodically — Meta deprecates Graph API versions roughly two years after release.
// Overridable via env so a version bump never needs a code change.
const GRAPH_VERSION = process.env.META_GRAPH_API_VERSION || 'v21.0'

function hashForMatching(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex')
}

/** The only events the site sends (src/lib/meta.ts): this public route forwards nothing else. */
const EVENTS = ['CompleteRegistration', 'InitiateCheckout', 'Purchase']

interface MetaCapiBody {
  eventName?: unknown
  eventId?: unknown
  email?: unknown
  eventSourceUrl?: unknown
}

const shortText = (value: unknown, max: number) => (typeof value === 'string' && value && value.length <= max ? value : undefined)

/**
 * What a purchase was worth, read from Stripe: a Purchase carries its Checkout session's id as its
 * event id. Null when it is not a paid session of the signed-in customer. An amount sent by the
 * browser is never repeated to Meta: anyone could write one.
 */
async function paidAmount(sessionId: string): Promise<{ value: number; currency: string } | null> {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id || !sessionId.startsWith('cs_')) return null
  const checkout = await getStripe().checkout.sessions.retrieve(sessionId)
  if (checkout.metadata?.userId !== session.user.id || checkout.payment_status !== 'paid') return null
  return { value: (checkout.amount_total ?? 0) / 100, currency: (checkout.currency ?? 'eur').toUpperCase() }
}

// Consent-gated Meta Conversions API sender, called from the client's trackEvent()
// helper (src/lib/meta.ts) with the same event_id as the browser-side pixel call, so
// Meta merges the two into a single deduplicated event.
export async function POST(req: NextRequest) {
  // Whatever happens below, this must never break the caller's flow (signup, checkout
  // redirect, ...) — a broken/misconfigured CAPI just means this one event isn't sent.
  try {
    const consent = parseConsentCookie(req.cookies.get(CONSENT_COOKIE_NAME)?.value)
    if (consent?.categories.marketing !== true) {
      console.log('[meta-capi] skipped: no-consent', { marketingGranted: consent?.categories.marketing ?? null })
      return NextResponse.json({ ok: true, skipped: 'no-consent' })
    }

    const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID
    const accessToken = process.env.META_CAPI_ACCESS_TOKEN
    if (!pixelId || !accessToken) {
      console.log('[meta-capi] skipped: not-configured', {
        pixelIdPresent: !!pixelId,
        accessTokenPresent: !!accessToken,
      })
      return NextResponse.json({ ok: true, skipped: 'not-configured' })
    }

    const body = (await req.json().catch(() => null)) as MetaCapiBody | null
    const eventName = EVENTS.find(name => name === body?.eventName)
    const eventId = shortText(body?.eventId, 200)
    if (!eventName || !eventId) {
      return NextResponse.json({ ok: false, error: 'known eventName and eventId are required' }, { status: 400 })
    }
    const ip = clientIp(req)
    if (!(await checkRateLimit(`meta-capi:${ip}`, 60, HOUR))) return NextResponse.json({ ok: true, skipped: 'rate-limited' })

    const amount = eventName === 'Purchase' ? await paidAmount(eventId) : null
    if (eventName === 'Purchase' && !amount) return NextResponse.json({ ok: true, skipped: 'not-a-paid-purchase' })

    const userData: Record<string, unknown> = {}
    const email = shortText(body?.email, 254)
    if (email) userData.em = [hashForMatching(email)]
    const fbp = req.cookies.get('_fbp')?.value
    const fbc = req.cookies.get('_fbc')?.value
    if (fbp) userData.fbp = fbp
    if (fbc) userData.fbc = fbc
    if (ip !== 'unknown') userData.client_ip_address = ip
    const userAgent = req.headers.get('user-agent')
    if (userAgent) userData.client_user_agent = userAgent

    const payload = {
      data: [{
        event_name: eventName,
        event_id: eventId,
        event_time: Math.floor(Date.now() / 1000),
        action_source: 'website',
        event_source_url: shortText(body?.eventSourceUrl, 2000),
        user_data: userData,
        ...(amount ? { custom_data: amount } : {}),
      }],
    }

    const graphRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      },
    )

    if (!graphRes.ok) {
      const rawText = await graphRes.text().catch(() => '')
      let graphJson: unknown = rawText
      try { graphJson = JSON.parse(rawText) } catch { /* not JSON — keep raw text */ }

      console.error('[meta-capi] Graph API error:', {
        pixelId,
        graphVersion: GRAPH_VERSION,
        accessTokenPresent: !!accessToken,
        accessTokenPrefix: accessToken ? `${accessToken.slice(0, 8)}***` : null,
        status: graphRes.status,
        response: graphJson,
      })

      // Dev-only: surface the real Graph API failure in the response body so it's
      // visible in the browser's Network tab, not just Vercel's server logs.
      if (process.env.NODE_ENV !== 'production') {
        return NextResponse.json({ ok: false, graph_status: graphRes.status, graph_response: graphJson })
      }
    } else {
      console.log('[meta-capi] success', {
        pixelId,
        graphVersion: GRAPH_VERSION,
        accessTokenPrefix: `${accessToken.slice(0, 8)}***`,
        eventName,
        eventId,
        status: graphRes.status,
      })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[meta-capi] failed to send event:', err)
    return NextResponse.json({ ok: true })
  }
}
