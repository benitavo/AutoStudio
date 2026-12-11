'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { BillingIntervalSwitch } from '@/components/BillingIntervalSwitch'
import { creditsText, euros, plansFor, shownPrice, yearlyPercent } from '@/lib/plan-price'
import type { ListedPlan } from '@/lib/plans.server'
import type { BillingInterval } from '@/lib/billing-interval'
import { TrackedLink } from '../../_components/TrackedLink'
import { useTr } from '@/i18n/tr'

const PLAN_META: Record<ListedPlan['id'], { desc: string; cta: string; href: string; badge?: string; highlight: boolean }> = {
  FREE:      { desc: 'Pour tester AutoStudio sur un premier véhicule, sans engagement.', cta: 'Commencer gratuitement', href: '/signup', highlight: false },
  MINI:      { desc: 'Pour les vendeurs qui publient quelques annonces par mois.', cta: 'Créer mon compte', href: '/signup?plan=mini', highlight: false },
  ESSENTIAL: { desc: 'Pour les concessions indépendantes qui publient régulièrement des annonces.', cta: 'Créer mon compte', href: '/signup?plan=essential', badge: 'Le plus populaire', highlight: true },
  PRO:       { desc: 'Pour les équipes qui traitent des annonces au quotidien.', cta: 'Créer mon compte', href: '/signup?plan=pro', highlight: false },
  BUSINESS:  { desc: 'Pour les groupes multi-sites avec des besoins de volume plus élevés.', cta: 'Créer mon compte', href: '/signup?plan=business', highlight: false },
}

export function PlanCards({ plans, promo }: { plans: ListedPlan[]; promo: { plan: string; label: string; discountedPrice: number } | null }) {
  const tr = useTr()
  const yearly = plans.some(p => p.yearlyPrice)
  const [interval, setInterval] = useState<BillingInterval>(yearly ? 'year' : 'month')
  const shown = plansFor(plans, interval)

  return (
    <>
      {yearly && (
        <div className="mb-10 flex justify-center">
          <BillingIntervalSwitch value={interval} onChange={setInterval} percent={yearlyPercent(plans)} />
        </div>
      )}
      <div className={cn('grid md:grid-cols-2 gap-5 mx-auto mb-10', shown.length > 4 ? 'lg:grid-cols-3 xl:grid-cols-5 max-w-7xl' : 'lg:grid-cols-4 max-w-6xl')}>
        {shown.map(plan => {
          const meta = PLAN_META[plan.id]
          const price = shownPrice(plan, interval)
          // The promo's price is a monthly one: the yearly price is already reduced.
          const planPromo = promo && promo.plan === plan.id && price.interval === 'month' ? promo : null
          const before = planPromo ? plan.price : price.before
          return (
            <div key={plan.id} data-plan={plan.id} className={cn(
              'relative rounded-3xl p-6 flex flex-col border transition-all',
              meta.highlight ? 'bg-offwhite border-accent-500/30 shadow-accent-md' : 'bg-white border-charcoal/[0.07] shadow-card',
            )}>
              {(planPromo || meta.badge) && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-accent-500 text-white text-xs font-bold whitespace-nowrap">
                  {planPromo ? (tr.locale === 'fr' ? planPromo.label : tr('Offre de lancement')) : tr(meta.badge ?? '')}
                </span>
              )}
              <div className="mb-6 flex-1">
                <h2 className="font-display font-bold text-xl mb-1 text-charcoal">{tr(plan.label)}</h2>
                <p className="text-xs mb-4 text-charcoal/50 md:min-h-[4rem]">{tr(meta.desc)}</p>
                <div className="flex items-baseline gap-1.5 mb-1 flex-wrap">
                  {before !== undefined && <span className="text-lg line-through text-charcoal/35 tabular-nums">{euros(before, tr.intl)}</span>}
                  <span className="text-[2.25rem] font-display font-bold leading-none text-charcoal tabular-nums">
                    {planPromo ? euros(planPromo.discountedPrice, tr.intl) : plan.id === 'FREE' ? tr('Gratuit') : euros(price.perMonth, tr.intl)}
                  </span>
                  {plan.id !== 'FREE' && <span className="text-sm text-charcoal/50">{tr('/mois')}</span>}
                  {planPromo && <span className="text-[11px] font-semibold text-accent-600 w-full">{tr('1ère année')}</span>}
                </div>
                {price.billedYearly !== undefined && <p className="text-xs text-charcoal/50 tabular-nums">{tr('{0} facturés une fois par an', [euros(price.billedYearly, tr.intl)])}</p>}
                <p className="text-xs mt-1 text-charcoal/60 font-medium">{creditsText(price, tr)}</p>
              </div>

              <TrackedLink href={meta.href} ctaId={`pricing_${plan.id.toLowerCase()}`} label={meta.cta} location="pricing_page"
                className={cn(
                  'text-center py-3 rounded-2xl text-sm font-semibold transition-all',
                  meta.highlight
                    ? 'bg-accent-500 hover:bg-accent-600 text-white shadow-accent-sm'
                    : 'border border-charcoal/[0.12] hover:border-accent-400 text-charcoal/70 hover:text-accent-600',
                )}>
                {tr(meta.cta)}
              </TrackedLink>
            </div>
          )
        })}
      </div>
    </>
  )
}
