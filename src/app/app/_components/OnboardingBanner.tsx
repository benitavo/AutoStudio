'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

const DISMISS_KEY = 'virtuauto-onboarding-dismissed'

interface Props {
  photoCount: number
  hasVideo: boolean
  hasDownloaded: boolean
  hasLogo: boolean
}

// Only steps with a real, checkable signal end up here — a checklist item that can
// never actually be marked done (no backing data) is worse than not showing one at all.
export default function OnboardingBanner({ photoCount, hasVideo, hasDownloaded, hasLogo }: Props) {
  const tr = useTr()
  const [dismissed, setDismissed] = useState(false)
  useEffect(() => {
    try { setDismissed(localStorage.getItem(DISMISS_KEY) === '1') } catch { /* storage unavailable: shown */ }
  }, [])
  const dismiss = () => {
    setDismissed(true)
    try { localStorage.setItem(DISMISS_KEY, '1') } catch { /* shown again next time */ }
  }

  const steps = [
    { id: 'account', label: tr('Créer votre compte'),          done: true,           href: null },
    { id: 'first',   label: tr('Générer votre premier rendu'), done: photoCount > 0, href: '/app/create?goal=photos' },
    { id: 'video',   label: tr('Créer votre première vidéo'),  done: hasVideo,       href: '/app/create' },
    { id: 'save',    label: tr('Télécharger un rendu pour votre annonce'), done: hasDownloaded, href: photoCount > 0 ? '/app/library' : '/app/create' },
    { id: 'logo',    label: tr('Ajouter votre logo'),          done: hasLogo,        href: '/app/brand-kit' },
  ]

  const completed = steps.filter(s => s.done).length
  const pct = (completed / steps.length) * 100

  if (dismissed || pct >= 100) return null

  return (
    <div className="rounded-2xl border border-as-line bg-gradient-to-br from-as-cream to-white overflow-hidden">
      <header className="flex items-start justify-between p-5 pb-3">
        <div>
          <div className="text-[11px] font-semibold tracking-widest uppercase text-as-amber mb-1">{tr('Pour bien démarrer')}</div>
          <h3 className="font-display font-semibold text-[15px] text-as-ink">{tr('Vos premières étapes')}</h3>
        </div>
        <button onClick={dismiss} className="hit-area relative text-as-muted hover:text-as-ink p-1" aria-label={tr('Masquer')}>
          <X className="w-3.5 h-3.5" />
        </button>
      </header>

      <div className="px-5 pb-3">
        <div className="flex items-center justify-between text-[11px] mb-1.5">
          <span className="text-as-muted">{tr('{0} sur {1} terminé{2}', [completed, steps.length, completed > 1 ? 's' : ''])}</span>
          <span className="text-as-amber font-semibold tabular-nums">{Math.round(pct)}%</span>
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
                step.done ? 'border-accent-500 bg-as-action text-as-ink' : 'border-charcoal/[0.18]',
              )}>
                {step.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
              </span>
              <span className={cn('flex-1', step.done ? 'text-as-muted line-through decoration-charcoal/20' : 'text-as-muted')}>
                {step.label}
              </span>
              {!step.done && step.href && <ChevronRight className="w-3.5 h-3.5 text-as-muted" />}
            </>
          )
          return (
            <li key={step.id}>
              {step.href && !step.done ? (
                <Link href={step.href} className="flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] transition-colors hover:bg-as-cream">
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
