'use client'

import { useState } from 'react'
import { CarFront, Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'
import { PresentationPlayer } from './PresentationPlayer'

// The gallery's strip, laid out as videotour.ai shows its own videos (31/12/2026, closer to its
// look, in a showroom): one row of tall rounded cards of one size, standing on a showroom floor
// lit under each, that slides by itself,
// endlessly (the list is drawn twice and the row moves by half its width, so the second copy takes
// the first one's place without a jump), fading out at both edges, every video playing silent, a
// pill naming the car under each, then its decor and settings. A switch between « YouTube » and « Instagram / TikTok » shows the same cars
// landscape or vertical.
//
// The row stops under the pointer, while something in it has the focus, when a video is listened
// to with its sound, and for good with the pause button (WCAG 2.2.2: anything that moves on its
// own for more than five seconds can be stopped). prefers-reduced-motion: the row never moves,
// it scrolls sideways under the finger instead, drawn once.

export type StripFormat = 'vertical' | 'landscape'
export interface StripExample { slug: string; car: string; decor: string; detail: string; alt: string }

const WIDTH: Record<StripFormat, string> = {
  vertical: 'w-[clamp(10rem,40vw,14rem)]',
  landscape: 'w-[clamp(17rem,76vw,27rem)]',
}
// Where the floor starts, from the row's bottom: where the cards touch it.
const FLOOR: Record<StripFormat, string> = { vertical: 'top-[calc(clamp(10rem,40vw,14rem)*16/9_+_0.5rem)]', landscape: 'top-[calc(clamp(17rem,76vw,27rem)*9/16_+_0.5rem)]' }
// About 45 pixels a second: slow enough to read a card's label as it passes.
const SECONDS: Record<StripFormat, number> = { vertical: 55, landscape: 95 }

// The networks' marks, drawn in the band's cream rather than in their own colours, to say which
// format goes where without bringing other palettes onto the site.
function YoutubeMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden>
      <rect x="2" y="5" width="20" height="14" rx="4" fill="currentColor" />
      <path d="M10 9v6l5.2-3z" className="fill-as-ink" />
    </svg>
  )
}
function InstagramMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
    </svg>
  )
}
function TiktokMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13.5 3.5v11.2a3.3 3.3 0 1 1-3.3-3.3" />
      <path d="M13.5 3.5c.4 2.6 2.2 4.3 4.8 4.6" />
    </svg>
  )
}

export function VideoStrip({ examples }: { examples: StripExample[] }) {
  const tr = useTr()
  const [format, setFormat] = useState<StripFormat>('landscape')
  const [stopped, setStopped] = useState(false)
  const vertical = format === 'vertical'

  const card = (e: StripExample, copy: boolean) => (
    <li key={`${e.slug}-${copy ? 'b' : 'a'}`} aria-hidden={copy || undefined} className={cn('shrink-0', WIDTH[format], copy && 'motion-reduce:hidden')}>
      <PresentationPlayer
        src={`/exemples/${e.slug}-${format}-${tr.locale}.mp4`}
        poster={`/exemples/${e.slug}-${format}-${tr.locale}.webp`}
        label={e.alt}
        soundLabel={tr('Écouter')}
        format={format}
        compact
        unfocusable={copy}
        onListen={() => setStopped(true)}
      />
      {/* The light falling on the floor under the card, as under a car in a showroom. */}
      <div aria-hidden className="mx-auto -mt-1 h-6 w-[85%] bg-[radial-gradient(50%_50%_at_50%_30%,rgba(235,203,148,0.28),transparent_100%)]" />
      <div className="mt-1 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-as-cream/10 px-3.5 py-1.5 text-sm font-semibold text-as-cream ring-1 ring-as-cream/20">
          <CarFront className="h-4 w-4 text-as-sand" aria-hidden />
          {e.car}
        </span>
        <p className="mt-2 text-sm font-medium text-as-sand">{e.decor}</p>
        <p className="mt-0.5 text-xs text-as-cream/65">{e.detail}</p>
      </div>
    </li>
  )

  return (
    <div className="mt-8">
      <div className="page-container flex flex-col items-center gap-4">
        {/* One switch, its two sides named by the networks: clicking a side's name picks it too. */}
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setFormat('landscape')}
            className={cn('inline-flex min-h-11 items-center gap-2 font-display text-[22px] font-extrabold leading-none transition-colors sm:text-[26px]', vertical ? 'text-as-cream/60 hover:text-as-cream' : 'text-as-cream')}
          >
            <YoutubeMark />
            YouTube
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={vertical}
            aria-label={tr('Format vertical, pour Instagram et TikTok')}
            onClick={() => setFormat(vertical ? 'landscape' : 'vertical')}
            className="relative inline-flex h-11 w-[4.5rem] shrink-0 items-center rounded-full bg-as-cream/10 p-1 ring-1 ring-as-cream/25"
          >
            <span className={cn('absolute inset-1 rounded-full transition-colors', vertical ? 'bg-as-action' : 'bg-as-cream/20')} aria-hidden />
            <span className={cn('relative h-9 w-9 rounded-full bg-as-cream shadow-md transition-transform motion-reduce:transition-none', vertical && 'translate-x-[1.75rem]')} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setFormat('vertical')}
            className={cn('inline-flex min-h-11 items-center gap-2 text-right font-display text-[22px] font-extrabold leading-[0.95] transition-colors sm:text-[26px]', vertical ? 'text-as-cream' : 'text-as-cream/60 hover:text-as-cream')}
          >
            <span>Instagram<br />/ TikTok</span>
            <InstagramMark />
            <TiktokMark />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setStopped(s => !s)}
          aria-pressed={stopped}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-as-cream/80 ring-1 ring-as-cream/20 hover:text-as-cream motion-reduce:hidden"
        >
          {stopped ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
          {stopped ? tr('Reprendre le défilement') : tr('Arrêter le défilement')}
        </button>
      </div>

      <div className="group relative mt-8 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] motion-reduce:overflow-x-auto motion-reduce:[mask-image:none]">
        {/* The showroom floor the cards stand on: a faint horizon line where they touch it, and the
            light falling on it from above. */}
        <div aria-hidden className={cn('pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,rgba(242,239,230,0.07),transparent_75%)] before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-[linear-gradient(90deg,transparent,rgba(235,203,148,0.45),transparent)]', FLOOR[format])} />
        {/* Drawn again when the format changes: every video starts from its beginning. */}
        <ul
          key={format}
          aria-label={tr('Vidéos d’exemple')}
          style={{ animationDuration: `${SECONDS[format]}s` }}
          className={cn(
            'relative flex w-max items-start gap-5 pb-6 pl-5 pt-2 animate-[strip_linear_infinite] group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused] motion-reduce:animate-none',
            stopped && '![animation-play-state:paused]',
          )}
        >
          {examples.map(e => card(e, false))}
          {examples.map(e => card(e, true))}
        </ul>
      </div>
    </div>
  )
}
