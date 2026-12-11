'use client'

import { cn } from '@/lib/utils'
import type { BillingInterval } from '@/lib/billing-interval'
import { useTr } from '@/i18n/tr'

// Monthly / yearly, as two segments: the public pricing (home, /pricing), the account's billing
// page and the editor's payment window, always starting on « Annuel ». `dark` is the home page.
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
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
          active
            ? dark ? 'bg-[#ECE8E1] text-[#0C0D0F]' : 'bg-charcoal text-white'
            : dark ? 'text-[#BDB8AF] hover:text-[#ECE8E1]' : 'text-charcoal/60 hover:text-charcoal',
        )}>
        {text}
        {badge && (
          <span className={cn('rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums', dark && !active ? 'bg-[#F2A93B] text-[#0C0D0F]' : 'bg-accent-100 text-accent-700')}>{badge}</span>
        )}
      </button>
    )
  }
  return (
    <div role="radiogroup" aria-label={tr('Facturation')}
      className={cn('inline-flex items-center gap-1 rounded-xl border p-1', dark ? 'border-[#2A2D31]' : 'border-charcoal/10 bg-white', className)}>
      {option('month', tr('Mensuel'))}
      {option('year', tr('Annuel'), percent > 0 ? `−${percent} %` : undefined)}
    </div>
  )
}
