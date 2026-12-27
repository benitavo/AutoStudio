import { cn } from '@/lib/utils'

// The VirtuAuto logo (2026-12-27), written by scripts/marketing/brand_logo.py: a V in two halves, the
// photo as taken and its render. Give it a height (h-*). `tone="light"` is for ink surfaces, where the
// V is the name's own initial.
const FILES = {
  dark: { src: '/logo-virtuauto.svg', width: 2522, height: 512 },
  light: { src: '/logo-virtuauto-clair.svg', width: 1788, height: 380 },
}

export function Logo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...FILES[tone]} alt="VirtuAuto" className={cn('w-auto object-contain', className)} />
}
