'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { chosenInterval, forgetChosenPlan, readChosenPlan } from '@/lib/chosen-plan'
import { useTr } from '@/i18n/tr'

// The plan picked on the pricing page before the account existed: paying needs a confirmed email,
// and the choice was lost on the way. Shown until the plan is activated or the reminder closed.
export function ChosenPlanBanner() {
  const tr = useTr()
  const [plan, setPlan] = useState<string | null>(null)
  useEffect(() => setPlan(readChosenPlan()), [])
  if (!plan) return null
  // In the link: the click forgets the choice before the billing page can read it.
  const interval = chosenInterval()
  return (
    <div className="mx-6 lg:mx-10 mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-as-line bg-white p-4">
      <p className="min-w-[14rem] flex-1 text-sm text-as-ink">{tr('Vous aviez choisi l’offre {0} : il ne reste qu’à l’activer.', [plan])}</p>
      <Link href={`/app/billing?plans=1${interval ? `&interval=${interval}` : ''}`} onClick={forgetChosenPlan} className="btn btn-primary text-sm">{tr('Activer mon offre')}</Link>
      <button onClick={() => { forgetChosenPlan(); setPlan(null) }} aria-label={tr('Masquer')} className="hit-area relative p-1 text-as-muted hover:text-as-ink">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
