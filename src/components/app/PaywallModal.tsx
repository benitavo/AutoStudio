'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Lock, RotateCcw, ShieldCheck, Star, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { trackEvent } from '@/lib/meta'
import { BillingIntervalSwitch } from '@/components/BillingIntervalSwitch'
import { creditsText, euros, plansFor, shownPrice, yearlyPercent, type PricedPlan } from '@/lib/plan-price'
import type { BillingInterval } from '@/lib/billing-interval'
import type { PendingAction } from '@/lib/editor-draft'
import { useTr } from '@/i18n/tr'

// The editor's payment window. Out of credits, the customer used to be sent to the billing page,
// away from the photos just uploaded; they now pay from here, Stripe returns to the editor, and
// the stopped action runs again (editor-draft.ts). The plans come first, the one-off packs under
// them; a subscriber sees the packs first. Every price comes from /api/pricing.

interface PricingAnswer {
  plans: (PricedPlan & { label: string })[]
  packs: { id: string; credits: number; price: number }[]
  promo: { plan: string; label: string; originalPrice: number; discountedPrice: number } | null
}

export type PaywallCheckout = { pack: string } | { plan: string; interval: BillingInterval }

const MIN_FEEDBACK_LENGTH = 15

export function PaywallModal({
  action, available, required, workspaceId, feedbackCreditGranted, loading, error, onClose, onCheckout, onCreditGranted,
}: {
  action: PendingAction
  available: number
  required: number
  workspaceId?: string
  feedbackCreditGranted: boolean
  /** The plan or pack whose checkout is being opened. */
  loading: string | null
  error: string | null
  onClose: () => void
  onCheckout: (body: PaywallCheckout) => void
  onCreditGranted: () => void
}) {
  const tr = useTr()
  const [pricing, setPricing] = useState<PricingAnswer | null>(null)
  const [failed, setFailed] = useState(false)
  const [plan, setPlan] = useState<string | null>(null)
  const [interval, setChosenInterval] = useState<BillingInterval>('year')
  const [packId, setPackId] = useState<string | null>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch('/api/pricing').then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))),
      fetch('/api/me').then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([p, me]: [PricingAnswer, { plan?: string } | null]) => {
      if (cancelled) return
      setPricing(p)
      setPlan(me?.plan ?? 'FREE')
      setPackId(p.packs[0]?.id ?? null)
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !loading) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loading, onClose])

  // Meta's mid-funnel signal, as on the billing page.
  const checkout = (body: PaywallCheckout, price: number) => {
    trackEvent('InitiateCheckout', { value: price, currency: 'EUR' })
    onCheckout(body)
  }

  const what = action === 'retouch' ? tr('votre retouche') : tr('votre rendu')
  const out = available === 0
  const subscribed = !!plan && plan !== 'FREE'
  const paid = pricing?.plans.filter(p => p.id !== 'FREE') ?? []
  const yearlyOn = paid.some(p => p.yearlyPrice)
  const shownInterval: BillingInterval = yearlyOn ? interval : 'month'
  const pack = pricing?.packs.find(p => p.id === packId) ?? null

  const plansSection = pricing && (
    <section className={subscribed ? 'mt-6 pt-5 border-t border-charcoal/10' : 'mt-5'} aria-labelledby="paywall-plans">
      <h4 id="paywall-plans" className="font-display font-bold text-lg text-charcoal">{subscribed ? tr('Changer de formule') : tr('Choisir une formule')}</h4>
      {subscribed ? (
        <p className="mt-1 text-sm text-charcoal/60">{tr('Votre abonnement se gère dans')}{' '}
          <Link href="/app/billing?upgrade=1" className="font-semibold text-accent-700 underline underline-offset-2">{tr('la page Facturation')}</Link>.
        </p>
      ) : (
        <>
          {yearlyOn && <BillingIntervalSwitch className="mt-3" value={interval} onChange={setChosenInterval} percent={yearlyPercent(paid)} />}
          <ul className="mt-3 divide-y divide-charcoal/10 border-t border-charcoal/10">
            {plansFor(paid, shownInterval).map(p => {
              const price = shownPrice(p, shownInterval)
              // A promo's price is a monthly one: the yearly price is already reduced.
              const promo = price.interval === 'month' && pricing.promo?.plan === p.id ? pricing.promo : null
              const featured = !!promo || (p.id === 'ESSENTIAL' && (price.interval === 'year' || !pricing.promo))
              const before = promo ? promo.originalPrice : price.before
              return (
                <li key={p.id} data-plan={p.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold text-charcoal">{tr(p.label)}</span>
                      {featured && <span className="text-xs font-semibold text-accent-700">{promo ? (tr.locale === 'fr' ? promo.label : tr('Offre de lancement')) : tr('Recommandé')}</span>}
                    </p>
                    <p className="text-sm text-charcoal/70 tabular-nums">
                      {before !== undefined && <span className="line-through text-as-muted mr-1">{euros(before, tr.intl)}</span>}
                      {tr('{0} /mois', [euros(promo ? promo.discountedPrice : price.perMonth, tr.intl)])}</p>
                    <p className="text-xs text-charcoal/60 tabular-nums">
                      {creditsText(price, tr)}
                      {price.billedYearly !== undefined && <span className="block">{tr('{0} facturés une fois par an', [euros(price.billedYearly, tr.intl)])}</span>}
                    </p>
                  </div>
                  <button type="button" disabled={!!loading}
                    onClick={() => checkout({ plan: p.id, interval: price.interval }, price.billedYearly ?? promo?.discountedPrice ?? price.perMonth)}
                    className={cn(
                      'shrink-0 min-h-11 px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50',
                      featured ? 'bg-as-action hover:bg-as-action-hover text-as-ink' : 'border border-charcoal/15 text-charcoal hover:border-accent-400',
                    )}>
                    {loading === p.id ? tr('Redirection…') : tr('Choisir')}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )

  const packsSection = pricing && pack && (
    <section className={subscribed ? 'mt-5' : 'mt-6 pt-5 border-t border-charcoal/10'} aria-labelledby="paywall-packs">
      <h4 id="paywall-packs" className="font-display font-bold text-lg text-charcoal">{subscribed ? tr('Recharger des crédits') : tr('Ou recharger une seule fois')}</h4>
      <p className="mt-0.5 text-sm text-charcoal/60">{tr('Ces crédits n’expirent jamais.')}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {pricing.packs.map(p => (
          <button key={p.id} type="button" onClick={() => setPackId(p.id)} aria-pressed={packId === p.id} data-pack={p.id}
            className={cn('rounded-xl p-3 text-left transition-colors', packId === p.id ? 'border-2 border-charcoal bg-accent-50' : 'border border-charcoal/15 bg-white hover:border-charcoal/40')}>
            <span className="block font-display font-bold text-2xl leading-none tabular-nums text-charcoal">{p.credits}</span>
            <span className="block mt-0.5 text-xs text-charcoal/60">{tr('crédits')}</span>
            <span className="block mt-1.5 text-sm tabular-nums font-semibold text-charcoal">{euros(p.price, tr.intl)}</span>
          </button>
        ))}
      </div>
      <button type="button" disabled={!!loading} data-paywall-pay onClick={() => checkout({ pack: pack.id }, pack.price)}
        className={cn(
          'mt-3 w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50',
          subscribed ? 'bg-as-action hover:bg-as-action-hover text-as-ink' : 'border border-charcoal/15 text-charcoal hover:border-accent-400',
        )}>
        <Lock className="w-4 h-4" strokeWidth={2} aria-hidden />
        {loading === pack.id ? tr('Redirection…') : tr('Payer {0} et lancer {1}', [euros(pack.price, tr.intl), action === 'retouch' ? tr('ma retouche') : tr('mon rendu')])}
      </button>
    </section>
  )

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-charcoal/40 backdrop-blur-sm" onClick={loading ? undefined : onClose} />
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 pointer-events-none">
        <div role="dialog" aria-modal="true" aria-labelledby="paywall-title" data-paywall={action}
          className="bg-white rounded-2xl w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6 pointer-events-auto shadow-card">
          <div className="flex items-start justify-between gap-3">
            <h3 id="paywall-title" className="font-display font-bold text-2xl leading-tight text-charcoal">
              {out ? tr('Vous avez utilisé tous vos crédits') : tr('Il vous manque des crédits')}
            </h3>
            <button onClick={onClose} disabled={!!loading} aria-label={tr('Fermer')} className="hit-area relative p-1.5 -m-1 rounded-lg text-charcoal/50 hover:text-charcoal hover:bg-charcoal/5 disabled:opacity-40">
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
          <p className="mt-2 text-sm text-charcoal/70">{tr('Il faut {0} crédit{1} pour lancer {2}{3}.', [required, required === 1 ? '' : 's', what, out ? '' : tr(', il vous en reste {0}', [available])])}</p>
          <p className="mt-2 flex items-start gap-2 text-sm text-charcoal">
            <RotateCcw className="w-4 h-4 text-accent-600 shrink-0 mt-0.5" strokeWidth={2} aria-hidden />
            <span>{tr('Après le paiement, vous revenez ici et {0} se lance automatiquement.', [what])}</span>
          </p>

          {failed && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{tr('Le paiement est temporairement indisponible. Réessayez dans un instant.')}</p>}
          {!pricing && !failed && (
            <div className="mt-5 space-y-3" aria-label={tr('Chargement')}>
              <div className="h-24 rounded-xl bg-charcoal/5 animate-pulse" />
              <div className="h-12 rounded-xl bg-charcoal/5 animate-pulse" />
            </div>
          )}
          {subscribed ? <>{packsSection}{plansSection}</> : <>{plansSection}{packsSection}</>}

          {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>}

          {out && workspaceId && !feedbackCreditGranted && (
            <div className="mt-5 pt-4 border-t border-charcoal/10">
              {feedbackOpen
                ? <FeedbackForm workspaceId={workspaceId} onGranted={() => { onCreditGranted(); onClose() }} />
                : <button onClick={() => setFeedbackOpen(true)} className="min-h-11 text-sm font-medium text-accent-700 underline underline-offset-2">{tr('Ou laissez un avis honnête pour 1 crédit gratuit')}</button>}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-sm text-charcoal/60">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden />{' '}{tr('Paiement sécurisé par Stripe')}</p>
            <button type="button" onClick={onClose} disabled={!!loading} className="min-h-11 text-sm text-charcoal/60 hover:text-charcoal underline underline-offset-2 disabled:opacity-40">{tr('Plus tard')}</button>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-charcoal/60">
            <Check className="w-3.5 h-3.5 text-accent-600" strokeWidth={2.25} aria-hidden />{' '}{tr('Vos photos et vos réglages sont conservés.')}</p>
        </div>
      </div>
    </>
  )
}

// One non-expiring credit for a short, honest piece of feedback, once per workspace (enforced by
// the server through feedbackCreditGrantedAt).
function FeedbackForm({ workspaceId, onGranted }: { workspaceId: string; onGranted: () => void }) {
  const tr = useTr()
  const [rating, setRating] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tooShort = message.trim().length < MIN_FEEDBACK_LENGTH

  const submit = async () => {
    if (tooShort || sending) return
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/feedback/credit-bonus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, message: message.trim(), rating: rating ?? undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(tr(data.message ?? 'Une erreur est survenue. Réessayez.'))
      onGranted()
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Une erreur est survenue. Réessayez.'))
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" onClick={() => setRating(n)} aria-label={tr('{0} étoile{1}', [n, n > 1 ? 's' : ''])} className="p-1.5">
            <Star className={cn('w-6 h-6 transition-colors', rating !== null && n <= rating ? 'fill-amber-400 text-amber-400' : 'text-charcoal/20')} />
          </button>
        ))}
      </div>
      <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} aria-label={tr('Votre avis')}
        placeholder={tr('Qu\'est-ce qui vous plaît, ou vous freine, avec AutoStudio ?')}
        className="w-full rounded-xl border border-charcoal/15 px-3 py-2 text-base sm:text-sm focus:outline-none focus:border-accent-400 resize-none" />
      <p className="text-xs text-charcoal/60">{tr('{0}/{1} caractères minimum', [message.trim().length, MIN_FEEDBACK_LENGTH])}</p>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <button onClick={submit} disabled={sending || tooShort} className="min-h-11 rounded-xl bg-as-action hover:bg-as-action-hover disabled:opacity-50 text-as-ink px-4 text-sm font-semibold transition-colors">
        {sending ? tr('Envoi…') : tr('Envoyer et recevoir mon crédit')}
      </button>
    </div>
  )
}
