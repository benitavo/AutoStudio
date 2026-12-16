'use client'

import { cn } from '@/lib/utils'
import type { BillingInterval } from '@/lib/billing-interval'
import { useTr } from '@/i18n/tr'

// Monthly / yearly, as two segments: the public pricing (home, /pricing), the account's billing
// page and the editor's payment window, always starting on « Annuel ». On the cream paper of the
// chart (DESIGN.md): the chosen side in ink, the discount on the amber; `dark` for an ink surface.
export function BillingIntervalSwitch({ value, onChange, percent, dark, className }: {
  value: BillingInterval
  onChange: (interval: BillingInterval) => void
  /** The yearly discount, in whole percents. */
  percent: number
  dark?: boolean
  className?: string
}) {
  const tr = useTr()
  const option = (interval: BillingInterval, text: string, badge?: string) => {
    const active = value === interval
    return (
      <button type="button" role="radio" aria-checked={active} onClick={() => onChange(interval)} data-interval={interval}
        className={cn(
          'inline-flex items-center gap-2 min-h-11 px-4 rounded-lg text-sm font-semibold transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-as-action',
          active
            ? dark ? 'bg-as-cream text-as-ink' : 'bg-as-ink text-as-cream'
            : dark ? 'text-as-cream/75 hover:text-as-cream' : 'text-as-muted hover:text-as-ink',
        )}>
        {text}
        {badge && (
          <span className="rounded-img bg-as-action px-1.5 py-0.5 text-xs font-semibold tabular-nums text-as-ink">{badge}</span>
        )}
      </button>
    )
  }
  return (
    <div role="radiogroup" aria-label={tr('Facturation')}
      className={cn('inline-flex items-center gap-1 rounded-card border p-1', dark ? 'border-as-cream/20' : 'border-as-line bg-as-surface', className)}>
      {option('month', tr('Mensuel'))}
      {option('year', tr('Annuel'), percent > 0 ? `−${percent} %` : undefined)}
    </div>
  )
}
