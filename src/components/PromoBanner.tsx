'use client'

import { useEffect, useState } from 'react'
import { X, Copy, Check, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

interface Promo {
  label: string
  plan: string
  originalPrice: number
  discountedPrice: number
  code: string
  endDate: string
}

const DISMISS_KEY = 'autostudio-promo-dismissed'

// Single source of truth for whether a promo is live is activePromo() in src/lib/pricing.ts —
// this just renders whatever /api/pricing already decided. Dismissing hides it for the
// session only (not forever): someone dismissing it on day 1 of the promo shouldn't lose it
// if they come back on day 20, still well within the window.
export function PromoBanner({ ctaHref }: { ctaHref: string }) {
  const tr = useTr()
  const [promo, setPromo] = useState<Promo | null>(null)
  const [dismissed, setDismissed] = useState(true) // starts hidden until we know both promo + dismissal state
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === '1')
    fetch('/api/pricing')
      .then(r => r.json())
      .then(d => setPromo(d.promo ?? null))
      .catch(() => {})
  }, [])

  if (!promo || dismissed) return null

  // timeZone: 'UTC' is intentional — this is a calendar date ("valid through Aug 31"), not a
  // real moment in time. Without it, toLocaleDateString uses the viewer's local timezone, so a
  // date stored as UTC midnight can display as the day before or after depending where the
  // visitor is (a real bug caught while testing this).
  const endDateLabel = promo.endDate
    ? new Date(promo.endDate).toLocaleDateString(tr.intl, { day: 'numeric', month: 'long', timeZone: 'UTC' })
    : null

  const dismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  const copyCode = (e: React.MouseEvent) => {
    e.preventDefault()
    navigator.clipboard.writeText(promo.code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div className="relative border-b border-as-sand bg-[#F7E9CF] text-as-ink">
      <div className="page-container flex items-center justify-center gap-2 sm:gap-3 py-2.5 pr-8 text-[13px] sm:text-sm flex-wrap text-center">
        <Sparkles className="w-4 h-4 text-as-amber shrink-0" strokeWidth={2} aria-hidden />
        <span className="font-semibold">{promo.label}</span>
        <span className="text-as-muted hidden sm:inline">·</span>
        <span>
          <span className="line-through text-as-muted mr-1">{tr('{0} €', [promo.originalPrice])}</span>
          <span className="font-bold text-as-amber">{tr('{0} €/mois', [promo.discountedPrice])}</span>
        </span>
        <span className="text-as-muted hidden sm:inline">·</span>
        <button
          onClick={copyCode}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-img bg-as-surface hover:bg-as-cream border border-as-ink/20 font-mono text-xs transition-colors"
          aria-label={tr('Copier le code promo')}
        >
          {copied ? <Check className="w-3 h-3 text-as-amber" /> : <Copy className="w-3 h-3 text-as-muted" />}
          {promo.code}
        </button>
        {endDateLabel && <span className="text-as-muted text-xs hidden md:inline">{tr('jusqu\'au {0}', [endDateLabel])}</span>}
        {/* Plain <a>, not next/link — this component renders inside both the marketing site
            (locale-prefixed routes, e.g. /fr/pricing) and the app shell (/app/* explicitly
            bypasses locale routing in middleware.ts), so no single Link helper is correct for
            both contexts. A full navigation for one promo CTA is a fine trade-off. */}
        <a
          href={ctaHref}
          className="ml-1 inline-flex items-center px-3 py-1 rounded-img bg-as-ink hover:bg-[#2A2D32] text-as-cream font-semibold text-xs transition-colors"
        >{tr('En profiter')}</a>
      </div>
      <button
        onClick={dismiss}
        aria-label={tr('Masquer')}
        className={cn(
          'absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-1.5 rounded-img text-as-muted hover:text-as-ink hover:bg-as-sand/60 transition-colors',
        )}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
