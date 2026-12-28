import { cn } from '@/lib/utils'

// The "VirtuAuto." wordmark (2026-12-28). Vector, about 6.2 times as wide as it is high: give
// it a height (h-*). `tone="light"` is the white one, for dark surfaces.
export function Logo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tone === 'light' ? '/logo-virtuauto-clair.svg' : '/logo-virtuauto.svg'}
      alt="VirtuAuto"
      width={1792}
      height={290}
      className={cn('w-auto object-contain', className)}
    />
  )
}
