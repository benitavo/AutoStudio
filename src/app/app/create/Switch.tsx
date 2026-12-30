import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** One choice, on or off, with what it changes and what it costs. */
export function Switch({ on, onChange, title, children, price, disabled }: { on: boolean; onChange: (on: boolean) => void; title: string; children?: ReactNode; price?: string; disabled?: boolean }) {
  return (
    <label className={cn('flex min-h-14 cursor-pointer items-center justify-between gap-4 border-b border-as-line py-3 last:border-0', disabled && 'cursor-not-allowed opacity-50')}>
      <span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] font-semibold">{title}{price && <span className="rounded-full bg-as-cream px-2 py-0.5 text-xs font-medium text-as-amber">{price}</span>}</span>
        {children && <span className="mt-0.5 block text-sm text-as-muted">{children}</span>}
      </span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={e => onChange(e.target.checked)} aria-label={title} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-as-line transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-as-ink peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-as-ink" />
    </label>
  )
}
