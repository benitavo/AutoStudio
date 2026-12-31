'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { euros } from '@/lib/plan-price'
import { useTr } from '@/i18n/tr'

/** Where both the band and the sidebar button lead: the billing page, scrolled to the plans. */
export const PRO_UPGRADE_HREF = '/app/billing?upgrade=1'

interface ProOffer { price: number; credits: number }

// A thin band above every page of a free account: what the Pro plan costs and gives, read from
// /api/pricing like every other price (never written by hand). Hidden while a promo runs, which
// has its own band (PromoBanner) just below.
export function ProBanner() {
  const tr = useTr()
  const [offer, setOffer] = useState<ProOffer | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/pricing')
      .then(r => r.json())
      .then(d => {
        if (cancelled || d.promo) return
        const pro = (d.plans ?? []).find((p: { id: string }) => p.id === 'PRO')
        if (pro?.price > 0) setOffer({ price: pro.price, credits: pro.credits })
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  if (!offer) return null

  return (
    <Link
      href={PRO_UPGRADE_HREF}
      className="group flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 bg-as-ink px-4 py-2 text-center text-[13px] text-as-cream sm:text-sm"
    >
      <span>
        <span className="font-semibold">{tr('Version Pro à {0}/mois', [euros(offer.price, tr.intl)])}</span>
        {' '}
        <span className="text-as-cream/70">{tr('({0} crédits par mois)', [offer.credits.toLocaleString(tr.intl)])}</span>
      </span>
      <span className="inline-flex items-center gap-1 font-semibold text-as-sand underline underline-offset-2 group-hover:text-as-action">
        {tr('Passer à la version Pro')}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2} aria-hidden />
      </span>
    </Link>
  )
}
