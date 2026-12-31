import { cn } from '@/lib/utils'

// The VirtuAuto lockup: the before/after car symbol (2026-12-31, also the favicon, src/app/icon.png)
// followed by the "VirtuAuto." wordmark (2026-12-28, vector, about 6.2 times as wide as it is high).
// Give it a height (h-*): the symbol takes all of it, the wordmark 58 % of it.
// `tone="light"` is the white wordmark, for dark surfaces; the symbol is dark in both tones.
export function Logo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <span role="img" aria-label="VirtuAuto" className={cn('inline-flex items-center gap-[0.3em]', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-virtuauto-symbole.png"
        alt=""
        width={256}
        height={256}
        className="aspect-square h-full w-auto"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={tone === 'light' ? '/logo-virtuauto-clair.svg' : '/logo-virtuauto.svg'}
        alt=""
        width={1792}
        height={290}
        className="h-[58%] w-auto object-contain"
      />
    </span>
  )
}
