import { cn } from '@/lib/utils'

// The "VirtuAuto IA." wordmark (2026-12-27). Vector, about 7.8 times as wide as it is high: give
// it a height (h-*). `tone="light"` is the white one, for dark surfaces.
export function Logo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tone === 'light' ? '/logo-virtuauto-ia-clair.svg' : '/logo-virtuauto-ia.svg'}
      alt="VirtuAuto IA"
      width={2260}
      height={290}
      className={cn('w-auto object-contain', className)}
    />
  )
}
