import { cn } from '@/lib/utils'

// The "AutoStudio IA." wordmark (2026-12-11). Vector, about 8.4 times as wide as it is high: give
// it a height (h-*). `tone="light"` is the white one, for dark surfaces.
export function Logo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={tone === 'light' ? '/logo-autostudio-ia-clair.svg' : '/logo-autostudio-ia.svg'}
      alt="AutoStudio IA"
      width={2432}
      height={290}
      className={cn('w-auto object-contain', className)}
    />
  )
}
