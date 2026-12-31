'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { TrackedLink } from '@/app/[locale]/(marketing)/_components/TrackedLink'
import { BillingIntervalSwitch } from '@/components/BillingIntervalSwitch'
import { carsFor, euros, PHOTOS_PER_CAR, plansFor, pricePerCar, pricePerRender, shownPrice, yearlyPercent } from '@/lib/plan-price'
import type { BillingInterval } from '@/lib/billing-interval'
import type { PublicPlan } from '@/lib/public-pricing'
import { useTr } from '@/i18n/tr'
import { fr } from '@/lib/typo'
import { Check } from './Section'

// The plans side by side, as Florelis' plan cards: white cards on the cream, near-square corners;
// the featured one has an ink border, the « Notre conseil » tab and the amber button. The price per
// car (PHOTOS_PER_CAR photos) makes plans comparable in a dealer's own unit: credits mean nothing to them. Once the yearly Stripe Prices exist (listPlans), a
// Monthly / Yearly switch sits above them, on « Annuel » first; Mini is sold yearly only, so it
// shows on that side alone. The promo's price is a monthly one: the yearly side shows none.
export function PricingPlans({
  plans,
  renderCost,
  location,
  ctaPrefix = `pricing_${location}`,
}: {
  plans: PublicPlan[]
  renderCost: number
  location: string
  /** The analytics ctaId is `${ctaPrefix}_${plan}`: the pricing page keeps its historical ids. */
  ctaPrefix?: string
}) {
  const tr = useTr()
  const yearly = plans.some(p => p.yearlyPrice)
  const [interval, setInterval] = useState<BillingInterval>(yearly ? 'year' : 'month')
  const shown = plansFor(plans, interval)
  const money = (n: number) => euros(n, tr.intl)

  return (
    <>
      {yearly && (
        <BillingIntervalSwitch value={interval} onChange={setInterval} percent={yearlyPercent(plans)} className="mb-8" />
      )}
      <div className={cn('grid gap-4 sm:grid-cols-2', shown.length > 4 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4')}>
        {shown.map(plan => {
          const shownAt = shownPrice(plan, interval)
          const promo = plan.promoPrice !== undefined && shownAt.interval === 'month'
          const perMonth = promo ? plan.promoPrice! : shownAt.perMonth
          const before = promo ? plan.price : shownAt.before
          const perRender = pricePerRender({ price: perMonth, credits: plan.credits }, renderCost)
          const perCar = pricePerCar({ price: perMonth, credits: plan.credits }, renderCost)
          const renders = Math.floor(shownAt.credits / renderCost)
          return (
            <div
              key={plan.id}
              data-plan={plan.id}
              className={cn(
                'relative flex flex-col rounded-card bg-as-surface p-6',
                plan.featured ? 'border-2 border-as-ink' : 'border border-as-line',
              )}
            >
              {plan.featured && (
                <span className="absolute -top-3 left-6 rounded-img bg-as-ink px-2.5 py-1 text-xs font-semibold text-as-cream">{tr('Notre conseil')}</span>
              )}
              <h3 className="font-display text-[28px] font-extrabold leading-none text-as-ink">{tr(plan.name)}</h3>
              <p className="mt-2 min-h-[2.75rem] text-sm leading-snug text-as-muted">{tr(plan.pitch)}</p>
              <div className="mt-5 flex flex-wrap items-baseline gap-x-2">
                {before !== undefined && <span className="text-lg text-as-muted line-through">{money(before)}</span>}
                <span className="font-display text-[3rem] font-extrabold leading-none tabular-nums text-as-ink">{money(perMonth)}</span>
                <span className="text-sm text-as-muted">{tr('par mois')}</span>
              </div>
              {promo && plan.promoLabel && (
                <p className="mt-1 text-xs font-semibold text-as-amber">{tr.locale === 'fr' ? plan.promoLabel : tr('Offre de lancement')}</p>
              )}
              {shownAt.billedYearly !== undefined && (
                <p className="mt-1.5 text-lg font-semibold leading-snug tabular-nums text-as-ink">{tr('{0} payés en une fois', [money(shownAt.billedYearly)])}</p>
              )}
              <div className="mt-4 rounded-img bg-as-cream px-3 py-3 text-as-ink">
                {perCar > 0 ? (
                  <>
                    <p className="flex flex-wrap items-baseline gap-x-1.5">
                      <span className="font-display text-[1.75rem] font-extrabold leading-none tabular-nums">{money(perCar)}</span>
                      <span className="text-sm font-semibold">{tr('par voiture')}</span>
                    </p>
                    <p className="mt-1.5 text-balance text-sm leading-snug text-as-muted">
                      {tr('{0} voitures par mois, {1} photos chacune', [carsFor(plan.credits, renderCost), PHOTOS_PER_CAR])}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-display text-[1.75rem] font-extrabold leading-none">{tr('Offert')}</p>
                    <p className="mt-1.5 text-balance text-sm leading-snug text-as-muted">{tr('De quoi essayer sur une première voiture')}</p>
                  </>
                )}
              </div>
              <p className="mt-3 text-sm font-semibold text-as-ink">
                {plan.price === 0
                  ? tr('{0} rendu{1} offert{2} une seule fois', [renders, renders > 1 ? 's' : '', renders > 1 ? 's' : ''])
                  : shownAt.interval === 'year'
                  ? tr('{0} rendus par an, donnés en une fois', [renders])
                  : tr('{0} rendu{1} par mois', [renders, renders > 1 ? 's' : ''])}
                {perRender > 0 && <span className="font-normal text-as-muted">{tr(', soit {0} la photo', [money(Math.round(perRender * 100) / 100)])}</span>}
              </p>
              <ul className="mt-5 flex flex-1 flex-col gap-2.5 border-t border-as-line pt-5 text-sm text-as-ink">
                {plan.features.map(f => (
                  <li key={f.text} className={f.notIncluded ? 'text-as-muted' : 'flex gap-2.5'}>{!f.notIncluded && <Check />}{tr(f.text, f.args)}</li>
                ))}
              </ul>
              <TrackedLink
                // The interval on screen follows the visitor to the sign-up, then to the payment.
                href={plan.price > 0 ? `${plan.href}&interval=${shownAt.interval}` : plan.href}
                ctaId={`${ctaPrefix}_${plan.id.toLowerCase()}`}
                label={plan.cta}
                location={location}
                className={cn('btn mt-6 w-full whitespace-normal px-3 text-center leading-tight', plan.featured ? 'btn-primary' : 'btn-secondary')}
              >
                {tr(plan.cta)}
              </TrackedLink>
            </div>
          )
        })}
      </div>
      {yearly && (
        <p className="mt-5 max-w-[60em] text-as-ink">
          {fr(tr('Au mois : sans engagement, résiliable à tout moment. À l’année : payée en une fois, non remboursée une fois commencée ; vous arrêtez le renouvellement quand vous voulez.'))}
        </p>
      )}
      <p className="mt-3 text-sm text-as-muted">
        {tr('Prix par voiture calculé pour {0} photos par voiture, quand tous les crédits du forfait sont utilisés.', [PHOTOS_PER_CAR])}
      </p>
    </>
  )
}
