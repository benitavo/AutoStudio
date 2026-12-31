'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { Check, ExternalLink, Plus, Lock, Zap, X, ArrowUpRight, Clock, ShieldCheck, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { trackEvent } from '@/lib/meta'
import { ANALYTICS_EVENTS, trackEvent as track } from '@/lib/analytics/client'
import { chosenInterval } from '@/lib/chosen-plan'
import { announceCredits } from '@/lib/credits-events'
import { useDialog } from '@/lib/use-dialog'
import { BillingIntervalSwitch } from '@/components/BillingIntervalSwitch'
import { creditsText, euros, plansFor, shownPrice, yearlyPercent } from '@/lib/plan-price'
import { firstPeriodTotal } from '@/lib/credit-code-total'
import { isBillingInterval, type BillingInterval } from '@/lib/billing-interval'
import { PLAN_LABELS } from '@/components/app/account'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { CancelDialog } from './CancelDialog'

interface PricingPlan {
  id: 'FREE' | 'MINI' | 'ESSENTIAL' | 'PRO' | 'BUSINESS'
  label: string
  price: number
  credits: number
  yearlyPrice?: number
  yearlyOnly?: boolean
}

interface CreditPack {
  id: 'pack1' | 'pack2' | 'pack3'
  credits: number
  price: number
}

interface Promo {
  label: string
  plan: string
  originalPrice: number
  discountedPrice: number
  code: string
  endDate: string
}

interface PricingData {
  plans: PricingPlan[]
  packs: CreditPack[]
  promo: Promo | null
}

// A short, reassuring reason to pick each paid plan — this page is a purchase decision point,
// bare credit numbers alone don't sell it. Kept local rather than importing the marketing
// site's PLAN_META to keep the app section's copy independent of the marketing pages'.
const PLAN_PITCH: Record<string, string> = {
  MINI:      trKey('Quelques annonces par mois, payées une fois pour l’année.'),
  ESSENTIAL: trKey('Pour les garages qui publient des annonces chaque semaine.'),
  PRO:       trKey('Pour les équipes qui produisent des rendus au quotidien.'),
  BUSINESS:  trKey('Volume et support dédié pour les groupes multi-sites.'),
}

interface WorkspaceInfo {
  workspaceId: string
  workspaceName: string
  plan: string
  billingInterval: BillingInterval | null
  creditsPerPeriod: number
  monthlyCredits: number
  bonusCredits: number
  subscriptionStatus: string
  renewalDate: string | null
  cancelAtPeriodEnd: boolean
  hasBillingAccount: boolean
}

interface CreditTx {
  id: string
  delta: number
  balanceAfter: number
  reason: string
  featureKey: string | null
  notes: string | null
  createdAt: string
}

const REASON_LABEL: Record<string, string> = {
  MONTHLY_GRANT: trKey('Crédit mensuel'),
  MONTHLY_RESET: trKey('Renouvellement mensuel'),
  PURCHASE: trKey('Achat'),
  PACK_PURCHASE: trKey('Achat de pack'),
  ENHANCEMENT: trKey('Génération IA'),
  REFUND: trKey('Remboursement'),
  ADJUSTMENT: trKey('Ajustement'),
  FEEDBACK_BONUS: trKey('Crédit offert'),
}

// The features' keys (src/lib/ai-features.ts) in the words the editor uses.
const FEATURE_LABEL: Record<string, string> = {
  imageGeneration: trKey('Rendu'),
  imageRetouch: trKey('Retouche'),
  marketingVideo: trKey('Vidéo'),
  presentationVideo: trKey('Vidéo de présentation'),
  presentationVideoText: trKey('Textes de la vidéo'),
}

/** What a payment just did, told after the reload that follows it. */
type PaidNotice = { ok: true; credits: number } | { ok: false }
const PAID_KEY = 'virtuauto-paid-notice'

export default function BillingPage() {
  const tr = useTr()
  const searchParams = useSearchParams()
  const router = useRouter()
  const [showTopUp, setShowTopUp]         = useState(false)
  const [workspace, setWorkspace]         = useState<WorkspaceInfo | null>(null)
  const [pricing, setPricing]             = useState<PricingData | null>(null)
  const [history, setHistory]             = useState<CreditTx[]>([])
  const [portalLoading, setPortalLoading] = useState(false)
  const [portalError, setPortalError]     = useState<string | null>(null)
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null)
  const [checkoutError, setCheckoutError]     = useState<string | null>(null)
  const [cancelLoading, setCancelLoading]     = useState(false)
  const [cancelError, setCancelError]         = useState<string | null>(null)
  const [cancelling, setCancelling]           = useState(false)
  /** Said once the cancellation is done, or when Stripe no longer knew the subscription. */
  const [cancelNotice, setCancelNotice]       = useState<string | null>(null)
  const [checkoutCancelled, setCheckoutCancelled] = useState(false)
  // Yearly first, as everywhere, unless another was chosen (below).
  const [interval, setChosenInterval]         = useState<BillingInterval>('year')
  // A credit code (src/lib/credit-codes.ts), typed here or carried by the link (?code=).
  const [codeInput, setCodeInput]             = useState('')
  const [code, setCode]                       = useState<{ code: string; firstPeriodCredits?: number; firstPeriodMultiplier?: number } | null>(null)
  const [codeOpen, setCodeOpen]               = useState(false)
  const [codeError, setCodeError]             = useState<string | null>(null)

  const [paidNotice, setPaidNotice]           = useState<PaidNotice | null>(null)

  const plan             = workspace?.plan ?? 'FREE'
  const monthlyCredits   = workspace?.monthlyCredits ?? 0
  const bonusCredits     = workspace?.bonusCredits ?? 0
  const totalCredits     = monthlyCredits + bonusCredits
  const currentPlanMeta  = pricing?.plans.find(p => p.id === plan)
  const yearlySub        = workspace?.billingInterval === 'year'
  // The credits of one billing period: a month's, or a year's for a yearly subscriber.
  const monthlyAllotment = workspace?.creditsPerPeriod ?? currentPlanMeta?.credits ?? 0
  const yearlyOn         = !!pricing?.plans.some(p => p.yearlyPrice)
  const shownInterval: BillingInterval = yearlyOn ? interval : 'month'
  const unlimited        = plan === 'UNLIMITED'
  // Stripe's words for a renewal that did not go through (webhooks/stripe).
  const paymentLate      = ['past_due', 'unpaid', 'incomplete'].includes(workspace?.subscriptionStatus ?? '')
  const planLabel        = !workspace ? '…' : tr(currentPlanMeta?.label ?? PLAN_LABELS[plan] ?? plan)
  const pct = monthlyAllotment > 0 ? (monthlyCredits / monthlyAllotment) * 100 : 0

  useEffect(() => {
    Promise.all([
      fetch('/api/me').then(r => r.json()),
      fetch('/api/pricing').then(r => r.json()),
    ]).then(([d, pricingData]) => {
      // Billing is fully gated behind email verification — a user who used their one free
      // unverified generation can browse the rest of the app, but not pay or see invoices.
      if (!d.emailVerified) {
        router.replace('/check-email')
        return
      }
      setWorkspace({
        workspaceId:        d.workspaceId,
        workspaceName:      d.workspaceName,
        plan:               d.plan ?? 'FREE',
        billingInterval:    d.billingInterval ?? null,
        creditsPerPeriod:   d.creditsPerMonth ?? 0,
        monthlyCredits:     d.monthlyCredits ?? 0,
        bonusCredits:       d.bonusCredits ?? 0,
        subscriptionStatus: d.subscriptionStatus ?? 'active',
        renewalDate:        d.renewalDate ?? null,
        cancelAtPeriodEnd:  !!d.cancelAtPeriodEnd,
        hasBillingAccount:  !!d.hasBillingAccount,
      })
      setPricing(pricingData)
      // The side picked on the public site, else the one already paid for.
      const wanted = new URLSearchParams(window.location.search).get('interval')
      const side = isBillingInterval(wanted) ? wanted : chosenInterval() ?? d.billingInterval
      if (side) setChosenInterval(side)
    }).catch(() => {})
  }, [router])

  useEffect(() => {
    if (!workspace?.workspaceId) return
    fetch(`/api/billing/history?workspaceId=${workspace.workspaceId}`)
      .then(r => r.json())
      .then(d => setHistory(d.transactions ?? []))
      .catch(() => {})
  }, [workspace?.workspaceId])

  // Landing here from a mid-cycle "recharge" link (the credits card's own "+ Recharger"
  // button, or an old already-sent email) opens straight into the one-time credit-pack
  // purchase flow.
  useEffect(() => {
    if (searchParams.get('topup') === '1') setShowTopUp(true)
  }, [searchParams])

  // Landing here from an "out of credits" moment (editor, retouch, kit marketing) instead
  // scrolls to the subscription plans — a FREE user with 0 credits gets more value from
  // subscribing to Essentiel than from a one-time top-up.
  const plansRef = useRef<HTMLDivElement>(null)
  const cameFromUpgrade = searchParams.get('upgrade') === '1'
  const showsPlans = cameFromUpgrade || searchParams.get('plans') === '1'
  useEffect(() => {
    if (showsPlans && pricing) {
      plansRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [showsPlans, pricing])

  const plansSeen = useRef(false)
  useEffect(() => {
    // Back from paying, the page is only passing through.
    if (!pricing || !workspace || plansSeen.current || searchParams.get('checkout') === 'success') return
    plansSeen.current = true
    track(ANALYTICS_EVENTS.PLANS_VIEWED, {
      plan: workspace.plan, workspaceId: workspace.workspaceId,
      source: cameFromUpgrade ? 'upgrade' : showsPlans ? 'plans' : searchParams.get('topup') === '1' ? 'topup' : 'direct',
    })
  }, [pricing, workspace, searchParams, cameFromUpgrade, showsPlans])

  // Back from Stripe without paying: said once, the address cleaned so that a reload does not repeat it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('checkout') !== 'cancelled') return
    setCheckoutCancelled(true)
    track(ANALYTICS_EVENTS.CHECKOUT_CANCELLED, {})
    window.history.replaceState(null, '', '/app/billing')
  }, [])

  useEffect(() => {
    try {
      const kept = sessionStorage.getItem(PAID_KEY)
      if (!kept) return
      sessionStorage.removeItem(PAID_KEY)
      setPaidNotice(JSON.parse(kept) as PaidNotice)
    } catch { /* storage unavailable: the new balance still shows */ }
  }, [])

  // Back from Stripe Checkout. First the safety net: /api/billing/fulfill grants what was paid
  // for if the webhook has not (yet) — the customer never depends on the webhook having worked —
  // and the page shows the new plan and credits at once. Then the Meta Purchase event, once per
  // session (real amount pulled from the completed Checkout session), so a refresh of this same
  // URL never double-counts the same purchase.
  useEffect(() => {
    if (searchParams.get('checkout') !== 'success') return
    const sessionId = searchParams.get('session_id')
    if (!sessionId) return

    const fulfil = fetch('/api/billing/fulfill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const paid: PaidNotice = d?.workspaceId && d.status !== 'skipped'
          ? { ok: true, credits: (d.monthlyCredits ?? 0) + (d.bonusCredits ?? 0) }
          : { ok: false }
        try { sessionStorage.setItem(PAID_KEY, JSON.stringify(paid)) } catch { /* no notice */ }
        if (!d?.workspaceId) return
        announceCredits((d.monthlyCredits ?? 0) + (d.bonusCredits ?? 0))
        setWorkspace(prev => prev && prev.workspaceId === d.workspaceId ? {
          ...prev,
          plan: d.plan ?? prev.plan,
          monthlyCredits: d.monthlyCredits,
          bonusCredits: d.bonusCredits,
          subscriptionStatus: d.subscriptionStatus ?? prev.subscriptionStatus,
          renewalDate: d.renewalDate ?? prev.renewalDate,
        } : prev)
      })
      .catch(() => {})

    const trackedKey = `meta_purchase_tracked_${sessionId}`
    const track = sessionStorage.getItem(trackedKey)
      ? Promise.resolve()
      : fetch(`/api/billing/checkout-session?session_id=${sessionId}`)
          .then(r => r.json())
          .then(d => {
            if (!d.paid) return
            sessionStorage.setItem(trackedKey, '1')
            trackEvent('Purchase', {
              eventId: sessionId,
              value: d.value,
              currency: d.currency ?? 'EUR',
              email: d.email ?? undefined,
            })
          })
          .catch(() => {})

    Promise.all([fulfil, track]).finally(() => window.location.replace('/app/billing')) // a full reload: plan, interval and allotment all changed
  }, [searchParams, router])

  // Cancels at the end of the paid period, or undoes it — from the app, whatever the Stripe
  // portal's configuration allows.
  const setCancellation = useCallback(async (resume: boolean, reason?: string) => {
    if (!workspace?.workspaceId || cancelLoading) return
    setCancelLoading(true)
    setCancelNotice(null)
    setCancelError(null)
    try {
      const res = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: workspace.workspaceId, resume, reason }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(tr(d.message ?? d.error ?? 'Une erreur est survenue.'))
      setCancelling(false)
      if (d.ended) {
        setWorkspace(prev => prev ? { ...prev, plan: 'FREE', billingInterval: null, cancelAtPeriodEnd: false, subscriptionStatus: 'canceled' } : prev)
        setCancelNotice(tr(d.message))
        return
      }
      setWorkspace(prev => prev ? { ...prev, cancelAtPeriodEnd: !!d.cancelAtPeriodEnd, renewalDate: d.renewalDate ?? prev.renewalDate } : prev)
      if (!resume) setCancelNotice(tr('Votre abonnement est annulé. Un e-mail vous le confirme.'))
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : tr('Une erreur est survenue.'))
    } finally {
      setCancelLoading(false)
    }
  }, [workspace, cancelLoading, tr])

  const openCancel = useCallback(() => { setCancelError(null); setCancelling(true) }, [])

  // On the free plan the main button leads to the plans on this page: that is what such a
  // dealer came for, and the Stripe portal of a workspace that never paid would only answer
  // "no billing history". One that paid once (a pack, or a plan since cancelled) keeps a
  // separate way to its invoices (hasBillingAccount).
  const showPlans = useCallback(() => {
    const plans = document.getElementById('changer-de-plan')
    plans?.scrollIntoView({ block: 'start' })
    plans?.focus({ preventScroll: true })
  }, [])

  const openPortal = useCallback(async () => {
    if (!workspace?.workspaceId || portalLoading) return
    setPortalLoading(true)
    setPortalError(null)
    try {
      const res = await fetch('/api/billing/portal', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ workspaceId: workspace.workspaceId }),
      })
      const { url, error } = await res.json().catch(() => ({}))
      if (!res.ok || !url) throw new Error(error)
      window.location.href = url
    } catch (e) {
      console.error('[billing] portal error:', e)
      setPortalError(tr('Le portail de facturation est momentanément indisponible. Réessayez dans un instant.'))
    } finally {
      setPortalLoading(false)
    }
  }, [workspace, portalLoading, tr])

  const workspaceId = workspace?.workspaceId
  const applyCode = useCallback(async (raw: string) => {
    if (!workspaceId || !raw.trim()) return
    setCodeError(null)
    const res = await fetch(`/api/billing/code?workspaceId=${encodeURIComponent(workspaceId)}&code=${encodeURIComponent(raw.trim())}`).catch(() => null)
    const d = await res?.json().catch(() => null)
    if (!res?.ok || !d) {
      setCode(null)
      setCodeError(tr(d?.error ?? 'Le code n’a pas pu être vérifié. Réessayez.'))
      return
    }
    setCode({ code: d.code, firstPeriodCredits: d.firstPeriodCredits ?? undefined, firstPeriodMultiplier: d.firstPeriodMultiplier ?? undefined })
  }, [workspaceId, tr])

  const linkCode = searchParams.get('code')
  useEffect(() => {
    if (!linkCode || !workspaceId) return
    setCodeOpen(true)
    setCodeInput(linkCode.toUpperCase())
    void applyCode(linkCode)
  }, [linkCode, workspaceId, applyCode])

  const startCheckout = useCallback(async (body: { plan?: string; pack?: string; interval?: BillingInterval }) => {
    if (!workspace?.workspaceId) return
    const key = body.plan ?? body.pack ?? ''
    setCheckoutLoading(key)
    setCheckoutError(null)

    // Fires before the checkout redirect — the only mid-funnel Meta signal that exists
    // today (PostHog's CHECKOUT_STARTED already covers this server-side, but Meta had
    // nothing between signup and a completed Purchase, which starves ad optimization).
    const target = pricing?.plans.find(p => p.id === body.plan)
    const price = body.plan
      ? body.interval === 'year' ? target?.yearlyPrice : target?.price
      : pricing?.packs.find(p => p.id === body.pack)?.price
    trackEvent('InitiateCheckout', { value: price, currency: 'EUR' })

    try {
      const res = await fetch('/api/billing/checkout', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ ...body, ...(body.plan && code ? { code: code.code } : {}), workspaceId: workspace.workspaceId }),
      })
      // A caught-elsewhere real bug this session: an unhandled server exception (e.g. Stripe
      // misconfigured) returns a non-JSON body, and res.json() throwing was previously
      // swallowed silently here — the button just stopped spinning with zero explanation.
      const { url, error, message } = await res.json().catch(() => {
        throw new Error(tr('Le paiement est temporairement indisponible. Réessayez dans un instant.'))
      })
      // `message` is the sentence meant for the dealer; `error` can be a code such as
      // "email_not_verified", which must never reach the screen as is.
      if (!res.ok) throw new Error(tr(message ?? (error?.includes(' ') ? error : null) ?? 'Le paiement a échoué. Réessayez.'))
      window.location.href = url
    } catch (e) {
      setCheckoutError(e instanceof Error ? e.message : tr('Le paiement a échoué. Réessayez.'))
      console.error('[billing] checkout error:', e)
      setCheckoutLoading(null)
    }
  }, [workspace, pricing, code, tr])

  const renewalDateLabel = workspace?.renewalDate
    ? new Date(workspace.renewalDate).toLocaleDateString(tr.intl, { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      {/* Header */}
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="mx-auto px-6 lg:px-10 py-8 lg:py-10 max-w-[1480px]">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-as-amber mb-2">{tr('Abonnement & facturation')}</div>
              <h1 className="font-display font-bold tracking-tight text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">{workspace ? tr('Plan {0}', [planLabel]) : tr('Abonnement')}
              </h1>
              <p className="text-as-muted mt-2 text-[15px]">
                {!workspace ? tr('Chargement…') : unlimited ? tr('Crédits illimités') : tr('{0} crédits disponibles', [totalCredits.toLocaleString(tr.intl)])}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={plan === 'FREE' ? showPlans : openPortal}
                disabled={portalLoading || !workspace}
                className="rounded-xl bg-as-action hover:bg-as-action-hover disabled:opacity-50 text-as-ink px-5 py-2.5 font-semibold text-sm transition-colors"
              >
                {portalLoading ? tr('Ouverture…') : plan === 'FREE' ? tr('Choisir un plan') : tr('Gérer mon plan')}
              </button>
            </div>
          </div>
          {portalError && (
            <p role="alert" className="mt-3 text-sm text-rose-600 md:text-right">{portalError}</p>
          )}
        </div>
      </section>

      <section className="mx-auto px-6 lg:px-10 py-8 max-w-[1480px] space-y-8">
        {(paidNotice || searchParams.get('checkout') === 'success') && (
          <p role="status" className={cn('rounded-2xl border px-5 py-4 text-sm font-medium', paidNotice && !paidNotice.ok ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>
            {!paidNotice
              ? tr('Paiement reçu, mise à jour de vos crédits…')
              : paidNotice.ok
                ? tr('Paiement reçu, merci ! Vous avez {0} crédits.', [paidNotice.credits.toLocaleString(tr.intl)])
                : tr('Votre paiement est en cours de confirmation. Vos crédits arrivent dans un instant : rechargez la page si besoin.')}
            {paidNotice?.ok && <>{' '}<Link href="/app/create" className="font-semibold underline underline-offset-2">{tr('Revenir à ma création')}</Link></>}
          </p>
        )}
        {checkoutCancelled && <p role="status" className="rounded-card border border-as-line bg-white px-5 py-4 text-sm font-medium text-as-ink">{tr('Paiement annulé, rien n’a été débité.')}</p>}
        {cancelNotice && <p role="status" className="rounded-card border border-as-line bg-white px-5 py-4 text-sm font-medium text-as-ink">{cancelNotice}</p>}
        <div className="grid lg:grid-cols-2 gap-4 max-w-2xl">

          {/* Plan card */}
          <div className="rounded-2xl border border-as-line bg-white shadow-sm p-6">
            <div className="flex items-start justify-between mb-5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-as-muted mb-1">{tr('Plan actuel')}</div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-bold text-2xl text-as-ink">
                    {planLabel}
                  </span>
                  {!!currentPlanMeta?.price && (
                    <span className="text-as-muted text-sm">{yearlySub && currentPlanMeta.yearlyPrice ? `${euros(currentPlanMeta.yearlyPrice, tr.intl)}/${tr('an')}` : `${euros(currentPlanMeta.price, tr.intl)}/${tr('mois')}`}</span>
                  )}
                </div>
              </div>
              {workspace && (
                <span className={cn('text-xs font-semibold border px-2 py-0.5 rounded', paymentLate ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700')}>
                  {plan === 'FREE' ? tr('Gratuit') : paymentLate ? tr('Paiement en attente') : tr('Actif')}
                </span>
              )}
            </div>

            <ul className="space-y-2 mb-5">
              <li className="flex items-center gap-2 text-sm text-as-muted">
                <Check className="w-3.5 h-3.5 text-as-amber flex-shrink-0" strokeWidth={2.5} />
                {unlimited ? tr('Crédits illimités') : plan === 'FREE' ? tr('Crédits offerts une seule fois, à l’inscription') : tr('{0} crédit{1} / {2}', [monthlyAllotment.toLocaleString(tr.intl), monthlyAllotment === 1 ? '' : 's', yearlySub ? tr('an') : tr('mois')])}
              </li>
              {/* Not while a payment is late: the date would announce a renewal that did not happen.
                  Never on the free plan: its credits are given once (pricing.ts, trialCredits). */}
              {renewalDateLabel && !paymentLate && plan !== 'FREE' && (
                <li className="flex items-center gap-2 text-sm text-as-muted">
                  <Clock className="w-3.5 h-3.5 text-as-amber flex-shrink-0" strokeWidth={2} />
                  {workspace?.cancelAtPeriodEnd && plan !== 'FREE'
                    ? tr('Se termine le {0}, puis passage au plan gratuit', [renewalDateLabel])
                    : tr('Renouvellement le {0}', [renewalDateLabel])}
                </li>
              )}
            </ul>

            <div className="pt-4 border-t border-as-line flex flex-wrap items-center justify-between gap-3">
              {plan === 'FREE' ? (
                <>
                  <button
                    onClick={showPlans}
                    disabled={!workspace}
                    className="hit-area relative text-as-amber hover:text-as-ink disabled:opacity-50 inline-flex items-center gap-1 text-sm font-medium"
                  >
                    {tr('Voir les plans')}
                  </button>
                  {workspace?.hasBillingAccount && (
                    <button
                      onClick={openPortal}
                      disabled={portalLoading}
                      className="hit-area relative text-as-muted hover:text-as-ink disabled:opacity-50 inline-flex items-center gap-1 text-sm font-medium"
                    >
                      {tr('Factures et paiements')}
                      <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={openPortal}
                  disabled={portalLoading || !workspace}
                  className="hit-area relative text-as-amber hover:text-as-ink disabled:opacity-50 inline-flex items-center gap-1 text-sm font-medium"
                >
                  {tr('Gérer mon plan')}
                  <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                </button>
              )}
              {plan !== 'FREE' && plan !== 'UNLIMITED' && (
                <button
                  onClick={() => (workspace?.cancelAtPeriodEnd ? void setCancellation(true) : openCancel())}
                  disabled={cancelLoading || !workspace}
                  className="text-as-muted hover:text-as-ink disabled:opacity-50 text-sm underline underline-offset-2"
                >
                  {cancelLoading ? '…' : workspace?.cancelAtPeriodEnd ? tr('Reprendre l’abonnement') : tr('Annuler l’abonnement')}
                </button>
              )}
            </div>
            {cancelError && !cancelling && <p role="alert" className="mt-2 text-sm text-rose-700">{cancelError}</p>}
          </div>

          {/* Credits card */}
          <div className="rounded-2xl border border-as-line bg-white shadow-sm p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-as-muted mb-1">{plan === 'FREE' ? tr('Crédits offerts') : yearlySub ? tr('Crédits de l’année') : tr('Crédits mensuels')}</div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-bold text-2xl tabular-nums text-as-ink">
                    {!workspace ? '…' : unlimited ? tr('Illimités') : monthlyCredits.toLocaleString(tr.intl)}
                  </span>
                  {workspace && !unlimited && plan !== 'FREE' && (
                    <span className="text-as-muted text-sm tabular-nums">
                      / {monthlyAllotment.toLocaleString(tr.intl)}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowTopUp(true)}
                disabled={!workspace}
                className="rounded-lg bg-as-action hover:bg-as-action-hover disabled:opacity-50 text-as-ink px-3 py-2.5 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3 h-3" strokeWidth={2.5} />{tr('Recharger')}</button>
            </div>

            {plan !== 'FREE' && <div className="space-y-1.5 mb-4">
              <div className="h-2 bg-accent-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-accent-500 to-accent-400 rounded-full transition-all"
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-as-muted">
                <span><span className="tabular-nums text-as-muted">{Math.min(100, Math.round(pct))} %</span>{' '}{tr('restants')}</span>
                <span>{tr('Expirent en fin de cycle')}</span>
              </div>
            </div>}

            <div className="pt-3 border-t border-as-line flex items-center justify-between">
              <div className="text-xs text-as-muted">{tr('Crédits achetés (n\'expirent jamais)')}</div>
              <div className="font-display font-bold text-as-ink tabular-nums">{bonusCredits.toLocaleString(tr.intl)}</div>
            </div>
          </div>

        </div>

        {/* Plans grid */}
        {pricing && (
          <div ref={plansRef}>
            {cameFromUpgrade && totalCredits === 0 && (
              <div className="rounded-2xl border border-as-line bg-as-cream px-5 py-4 mb-4 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-as-amber shrink-0 mt-0.5" strokeWidth={1.75} />
                <p className="text-sm text-accent-800">{plan === 'FREE' ? tr('Vous avez utilisé tous vos crédits offerts : choisissez un forfait ou un pack pour continuer.') : tr('Vous avez utilisé tous vos crédits : rechargez, ou passez à une formule supérieure.')}</p>
              </div>
            )}
            <h2 id="changer-de-plan" tabIndex={-1} className="font-display font-bold text-lg text-as-ink mb-3 outline-none">{tr('Changer de plan')}</h2>
            {yearlyOn && <div className="mb-6"><BillingIntervalSwitch value={interval} onChange={setChosenInterval} percent={yearlyPercent(pricing.plans)} /></div>}
            <div className={cn('grid sm:grid-cols-2 gap-3 items-stretch', plansFor(pricing.plans, shownInterval).length > 4 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4')}>
              {plansFor(pricing.plans, shownInterval).map((p) => {
                const price = shownPrice(p, shownInterval)
                // A monthly subscriber may move to the yearly side of the same plan, and back.
                const isCurrent = p.id === plan && (p.id === 'FREE' || !workspace?.billingInterval || workspace.billingInterval === price.interval)
                const isSwitch = p.id === plan && !isCurrent
                // A promo's price is a monthly one: the yearly price is already reduced.
                const isPromo = price.interval === 'month' && pricing.promo && pricing.promo.plan === p.id
                // Recommended defaults to Essentiel; a live promo on a different plan takes
                // over that visual slot instead, so there's still exactly one emphasized card,
                // not two competing for attention.
                const isFeatured = isPromo || (p.id === 'ESSENTIAL' && (price.interval === 'year' || !pricing.promo))
                // A code's extra is worked out on one month, whatever the interval (fulfillment.ts).
                const firstTotal = code && p.id !== 'FREE' ? price.credits + firstPeriodTotal(code, p.credits) - p.credits : price.credits
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'relative rounded-2xl border p-5 flex flex-col transition-all',
                      isCurrent ? 'border-accent-400 bg-as-cream'
                        : isFeatured ? 'border-accent-300 bg-white shadow-card ring-1 ring-accent-200'
                        : 'border-as-line bg-white',
                    )}
                  >
                    {isFeatured && !isCurrent && (
                      <span className={cn(
                        'absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap flex items-center gap-1',
                        isPromo ? 'bg-rose-700 text-white' : 'bg-as-ink text-as-cream',
                      )}>
                        {isPromo ? <Sparkles className="w-3 h-3" /> : null}
                        {isPromo ? (tr.locale === 'fr' ? pricing.promo!.label : tr('Offre de lancement')) : tr('Notre conseil')}
                      </span>
                    )}
                    <div className="font-display font-bold text-as-ink mb-1">{tr(p.label)}</div>
                    <div className="flex items-baseline gap-1.5 mb-1 flex-wrap">
                      {(isPromo || price.before !== undefined) && (
                        <span className="text-sm line-through text-as-muted">{euros(isPromo ? pricing.promo!.originalPrice : price.before!, tr.intl)}</span>
                      )}
                      <span className="text-2xl font-display font-bold text-as-ink">
                        {isPromo ? euros(pricing.promo!.discountedPrice, tr.intl) : p.price > 0 ? euros(price.perMonth, tr.intl) : tr('Gratuit')}
                      </span>
                      {p.price > 0 && <span className="text-xs text-as-muted font-normal">{tr('/mois')}</span>}
                    </div>
                    <div className="text-xs text-as-muted mb-3">
                      {price.billedYearly !== undefined && <span className="block">{tr('{0} facturés une fois par an', [euros(price.billedYearly, tr.intl)])}</span>}
                      {creditsText(price, tr)}
                      {firstTotal > price.credits && (
                        <span className="block font-semibold text-[#2F6B3A]">{tr('Avec {0} : {1} crédits {2}', [code!.code, firstTotal.toLocaleString(tr.intl), price.interval === 'year' ? tr('la première année') : tr('le premier mois')])}</span>
                      )}
                    </div>
                    {PLAN_PITCH[p.id] && (
                      <p className="text-xs text-as-muted leading-relaxed mb-4">{tr(PLAN_PITCH[p.id])}</p>
                    )}
                    <div className="mt-auto">
                      {isCurrent ? (
                        <span className="block text-center text-xs font-semibold uppercase tracking-wide text-as-amber py-2">{tr('Plan actuel')}</span>
                      ) : p.id === 'FREE' ? (
                        // The free plan is where a cancelled one ends: nothing to choose once it is.
                        workspace?.cancelAtPeriodEnd || unlimited ? null : <button
                          onClick={openCancel}
                          disabled={!workspace}
                          className="w-full rounded-lg border border-as-line hover:bg-charcoal/[0.04] text-as-muted text-sm font-semibold py-2 transition-colors"
                        >{tr('Rétrograder')}</button>
                      ) : (
                        <button
                          onClick={() => startCheckout({ plan: p.id, interval: price.interval })}
                          disabled={checkoutLoading === p.id}
                          className={cn(
                            'w-full rounded-lg disabled:opacity-50 text-sm font-semibold py-2.5 flex items-center justify-center gap-1.5 transition-all',
                            isFeatured
                              ? 'bg-as-action hover:bg-as-action-hover text-as-ink shadow-accent-sm hover:shadow-accent-md'
                              : 'border border-charcoal/[0.12] hover:border-accent-400 text-as-muted hover:text-as-amber',
                          )}
                        >
                          {checkoutLoading === p.id ? tr('Redirection…') : <>{isSwitch ? (price.interval === 'year' ? tr('Passer à l’annuel') : tr('Passer au mensuel')) : tr('Passer à {0}', [tr(p.label)])} <ArrowUpRight className="w-3.5 h-3.5" /></>}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            {!unlimited && (
              <p className="mt-4 max-w-[70ch] text-sm text-as-muted">
                {plan === 'FREE' ? tr('En vous abonnant, les crédits de la formule remplacent vos crédits gratuits restants. Vos crédits achetés restent à vous.')
                  : yearlySub ? tr('Changer de formule arrête aussitôt l’année en cours : ses mois restants ne sont pas remboursés, mais ses crédits restants rejoignent vos crédits achetés, qui n’expirent jamais.')
                  : tr('Changer de formule prend effet aussitôt : les nouveaux crédits remplacent vos crédits mensuels restants, et les jours non utilisés sont déduits de votre prochaine facture. Vos crédits achetés restent à vous.')}
              </p>
            )}
            {checkoutError && (
              <p role="alert" className="text-center text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5 mt-4 max-w-md mx-auto">
                {checkoutError}
              </p>
            )}
            <div className="mt-4 flex flex-col items-center gap-2">
              {!codeOpen ? (
                <button onClick={() => setCodeOpen(true)} className="hit-area relative text-sm text-as-muted hover:text-as-ink underline underline-offset-2">{tr('J’ai un code')}</button>
              ) : code ? (
                <p className="text-sm text-emerald-700 font-medium">{tr('Code {0} appliqué. Choisissez votre formule.', [code.code])}</p>
              ) : (
                <form onSubmit={e => { e.preventDefault(); void applyCode(codeInput) }} className="flex gap-2">
                  <input value={codeInput} onChange={e => setCodeInput(e.target.value.toUpperCase())} aria-label={tr('Code')} placeholder={tr('Votre code')} className="w-44 rounded-lg border border-charcoal/15 bg-white px-3 py-2 text-sm focus:outline-none focus:border-accent-400" />
                  <button type="submit" className="rounded-lg border border-charcoal/15 px-4 py-2 text-sm font-semibold text-charcoal/70 hover:border-accent-400">{tr('Appliquer')}</button>
                </form>
              )}
              {codeError && <p role="alert" className="text-sm text-rose-600">{codeError}</p>}
            </div>
            <p className="flex items-center justify-center gap-1.5 text-xs text-as-muted mt-4">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />{tr('Paiement sécurisé par Stripe · Résiliable à tout moment, sans engagement')}</p>
          </div>
        )}

        {/* Credit history */}
        {history.length > 0 && (
          <div>
            <h2 className="font-display font-bold text-lg text-as-ink mb-3">{tr('Historique des crédits')}</h2>
            <div role="region" aria-label={tr('Historique des crédits')} tabIndex={0} className="rounded-2xl border border-as-line bg-white shadow-sm overflow-x-auto">
              <table className="w-full text-[13px] sm:text-sm">
                <tbody>
                  {history.map((tx) => (
                    <tr key={tx.id} className="border-b border-as-line last:border-0">
                      <td className="px-2.5 sm:px-4 py-3 text-as-muted">
                        {new Date(tx.createdAt).toLocaleDateString(tr.intl, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="px-2.5 sm:px-4 py-3 text-as-muted">
                        {tr(REASON_LABEL[tx.reason] ?? tx.reason)}
                        {tx.featureKey && <span className="text-as-muted"> · {tr(FEATURE_LABEL[tx.featureKey] ?? tx.featureKey)}</span>}
                      </td>
                      <td className={cn('px-2.5 sm:px-4 py-3 text-right font-semibold tabular-nums', tx.delta >= 0 ? 'text-emerald-600' : 'text-as-muted')}>
                        {tx.delta >= 0 ? '+' : ''}{tx.delta}
                      </td>
                      <td className="px-2.5 sm:px-4 py-3 text-right text-as-muted tabular-nums">{tx.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {cancelling && (
        <CancelDialog
          endsOn={renewalDateLabel}
          loading={cancelLoading}
          error={cancelError}
          onClose={() => setCancelling(false)}
          onSmaller={() => { setCancelling(false); window.setTimeout(showPlans) }}
          onConfirm={reason => void setCancellation(false, reason)}
        />
      )}

      {showTopUp && pricing && (
        <TopUpModal
          workspaceId={workspace?.workspaceId ?? ''}
          packs={pricing.packs}
          onClose={() => setShowTopUp(false)}
          onCheckout={startCheckout}
          loading={checkoutLoading}
          error={checkoutError}
        />
      )}
    </div>
  )
}

function TopUpModal({
  workspaceId, packs, onClose, onCheckout, loading, error,
}: {
  workspaceId: string
  packs: CreditPack[]
  onClose: () => void
  error: string | null
  onCheckout: (body: { pack: string }) => void
  loading: string | null
}) {
  const tr = useTr()
  const [selected, setSelected] = useState(packs[1]?.id ?? packs[0].id)
  const pack = packs.find((p) => p.id === selected)!
  const perCredit = pack.price / pack.credits
  const dialog = useRef<HTMLDivElement>(null)
  useDialog(dialog, onClose)

  return (
    <>
      <div className="fixed inset-0 z-40 bg-charcoal/30 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="topup-title" className="bg-white border border-as-line rounded-2xl w-full max-w-xl max-h-full overflow-y-auto p-6 pointer-events-auto shadow-card">
          <div className="flex items-start justify-between mb-5">
            <div>
              <h3 id="topup-title" className="font-display font-semibold text-lg text-as-ink">{tr('Recharger des crédits')}</h3>
              <p className="text-sm text-as-muted mt-0.5">{tr('Les achats ponctuels n\'expirent jamais.')}</p>
            </div>
            <button onClick={onClose} aria-label={tr('Fermer')} className="hit-area relative p-1 rounded hover:bg-as-cream text-as-muted">
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {packs.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelected(p.id)}
                aria-pressed={selected === p.id}
                className={cn(
                  'relative rounded-xl border p-4 text-left transition-colors',
                  selected === p.id
                    ? 'border-accent-400 bg-as-cream'
                    : 'border-as-line bg-white hover:bg-charcoal/[0.04]',
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Zap className="w-4 h-4 text-as-amber" strokeWidth={2} />
                  <span className="font-display font-bold text-lg tabular-nums text-as-ink">{p.credits.toLocaleString(tr.intl)}</span>
                  <span className="text-sm text-as-muted">{tr('crédits')}</span>
                </div>
                <span className="tabular-nums font-semibold text-as-ink">{euros(p.price, tr.intl)}</span>
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-as-line bg-as-cream p-4 space-y-2 text-sm">
            <div className="flex justify-between text-as-muted"><span>{tr('Crédits')}</span><span className="tabular-nums text-as-ink">{pack.credits.toLocaleString(tr.intl)}</span></div>
            <div className="flex justify-between text-as-muted"><span>{tr('Prix')}</span><span className="tabular-nums text-as-ink">{euros(pack.price, tr.intl)}</span></div>
            <div className="flex justify-between text-as-muted"><span>{tr('Prix / crédit')}</span><span className="tabular-nums text-as-ink">{euros(Math.round(perCredit * 100) / 100, tr.intl)}</span></div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3.5 py-2.5 mt-4">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 mt-5">
            <p className="hidden sm:flex items-center gap-1.5 text-xs text-as-muted">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />{tr('Paiement sécurisé par Stripe')}</p>
            <div className="flex gap-2 ml-auto">
              <button onClick={onClose} className="rounded-lg border border-as-line bg-white hover:bg-charcoal/[0.04] px-3.5 py-2 text-sm text-as-muted">{tr('Annuler')}</button>
              <button
                onClick={() => onCheckout({ pack: pack.id })}
                disabled={loading === pack.id || !workspaceId}
                className="rounded-lg bg-as-action hover:bg-as-action-hover disabled:opacity-60 text-as-ink px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Lock className="w-3.5 h-3.5" strokeWidth={2} />
                {loading === pack.id ? tr('Redirection…') : tr('Payer {0}', [euros(pack.price, tr.intl)])}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
