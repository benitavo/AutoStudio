'use client'

import { useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'
import { PresentationPlayer } from './PresentationPlayer'

// The gallery's strip, laid out as videotour.ai shows its own videos: one row of cards of one
// size that slides by itself, endlessly (the list is drawn twice and the row moves by half its
// width, so the second copy takes the first one's place without a jump), fading out at both
// edges, every video playing silent, one label under each. A switch shows the same cars vertical
// (Reels, TikTok) or landscape (YouTube).
//
// The row stops under the pointer, while something in it has the focus, when a video is listened
// to with its sound, and for good with the pause button (WCAG 2.2.2: anything that moves on its
// own for more than five seconds can be stopped). prefers-reduced-motion: the row never moves,
// it scrolls sideways under the finger instead, drawn once.

export type StripFormat = 'vertical' | 'landscape'
export interface StripExample { slug: string; label: string; detail: string; alt: string }

const WIDTH: Record<StripFormat, string> = {
  vertical: 'w-[clamp(9.5rem,38vw,13.5rem)]',
  landscape: 'w-[clamp(17rem,76vw,27rem)]',
}
// About 45 pixels a second: slow enough to read a card's label as it passes.
const SECONDS: Record<StripFormat, number> = { vertical: 50, landscape: 95 }

export function VideoStrip({ examples }: { examples: StripExample[] }) {
  const tr = useTr()
  const [format, setFormat] = useState<StripFormat>('landscape')
  const [stopped, setStopped] = useState(false)

  const formats: { id: StripFormat; label: string; use: string }[] = [
    { id: 'landscape', label: tr('Paysage'), use: 'YouTube, Facebook' },
    { id: 'vertical', label: tr('Vertical'), use: 'Reel, TikTok, Story' },
  ]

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
      <p className="mt-3 text-center">
        <span className="inline-block rounded-full bg-as-cream/10 px-3 py-1 text-sm font-semibold text-as-cream ring-1 ring-as-cream/15">{e.label}</span>
      </p>
      <p className="mt-1.5 text-center text-xs text-as-cream/65">{e.detail}</p>
    </li>
  )

  return (
    <div className="mt-10">
      <div className="page-container flex flex-wrap items-center justify-center gap-3">
        <div role="radiogroup" aria-label={tr('Format des vidéos')} className="inline-flex rounded-full bg-as-cream/10 p-1 ring-1 ring-as-cream/15">
          {formats.map(f => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={format === f.id}
              onClick={() => setFormat(f.id)}
              className={cn(
                'min-h-11 rounded-full px-4 text-left text-sm leading-tight transition-colors',
                format === f.id ? 'bg-as-cream text-as-ink' : 'text-as-cream/80 hover:text-as-cream',
              )}
            >
              <span className="block font-semibold">{f.label}</span>
              <span className={cn('block text-xs', format === f.id ? 'text-as-ink/70' : 'text-as-cream/60')}>{f.use}</span>
            </button>
          ))}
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

      <div className="group mt-8 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)] motion-reduce:overflow-x-auto motion-reduce:[mask-image:none]">
        {/* Drawn again when the format changes: every video starts from its beginning. */}
        <ul
          key={format}
          aria-label={tr('Vidéos d’exemple')}
          style={{ animationDuration: `${SECONDS[format]}s` }}
          className={cn(
            'flex w-max items-start gap-5 pb-2 pl-5 animate-[strip_linear_infinite] group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused] motion-reduce:animate-none',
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
