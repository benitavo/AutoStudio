'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

interface Props {
  photoCount: number
}

// Only steps with a real, checkable signal end up here — a checklist item that can
// never actually be marked done (no backing data) is worse than not showing one at all.
export default function OnboardingBanner({ photoCount }: Props) {
  const tr = useTr()
  const [dismissed, setDismissed] = useState(false)

  const steps = [
    { id: 'account', label: tr('Créer votre compte'),          done: true,           href: null },
    { id: 'first',   label: tr('Générer votre premier rendu'), done: photoCount > 0, href: '/app/editor' },
  ]

  const completed = steps.filter(s => s.done).length
  const pct = (completed / steps.length) * 100

  if (dismissed || pct >= 100) return null

  return (
    <div className="rounded-2xl border border-accent-200 bg-gradient-to-br from-accent-50 to-white overflow-hidden">
      <header className="flex items-start justify-between p-5 pb-3">
        <div>
          <div className="text-[11px] font-semibold tracking-widest uppercase text-accent-600 mb-1">{tr('Pour bien démarrer')}</div>
          <h3 className="font-display font-semibold text-[15px] text-charcoal">{tr('Finalisez votre configuration')}</h3>
        </div>
        <button onClick={() => setDismissed(true)} className="text-charcoal/35 hover:text-charcoal p-1" aria-label={tr('Masquer')}>
          <X className="w-3.5 h-3.5" />
        </button>
      </header>

      <div className="px-5 pb-3">
        <div className="flex items-center justify-between text-[11px] mb-1.5">
          <span className="text-charcoal/50">{tr('{0} sur {1} terminé{2}', [completed, steps.length, completed > 1 ? 's' : ''])}</span>
          <span className="text-accent-600 font-semibold tabular-nums">{Math.round(pct)}%</span>
        </div>
        <div className="h-1 rounded-full bg-accent-100 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-accent-500 to-accent-400 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <ul className="px-2 pb-3">
        {steps.map((step) => {
          const content = (
            <>
              <span className={cn(
                'w-4 h-4 shrink-0 rounded-full flex items-center justify-center border',
                step.done ? 'border-accent-500 bg-accent-500 text-white' : 'border-charcoal/[0.18]',
              )}>
                {step.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
              </span>
              <span className={cn('flex-1', step.done ? 'text-charcoal/40 line-through decoration-charcoal/20' : 'text-charcoal/80')}>
                {step.label}
              </span>
              {!step.done && step.href && <ChevronRight className="w-3.5 h-3.5 text-charcoal/30" />}
            </>
          )
          return (
            <li key={step.id}>
              {step.href && !step.done ? (
                <Link href={step.href} className="flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] transition-colors hover:bg-accent-50">
                  {content}
                </Link>
              ) : (
                <div className="flex items-center gap-3 px-3 py-2 rounded-xl text-[13px]">
                  {content}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
