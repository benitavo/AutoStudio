'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { cn } from '@/lib/utils'

// The example video plays by itself, silent, once half of it is on the screen, and pauses when it
// leaves: a poster behind a play button showed none of what the video does (its sentences, its
// cuts), which is what the visitor came to see. preload="none": its file (about 1.5 MB) is only
// fetched by the first play(), so a visitor who never scrolls this far never downloads it.
// One button brings the voice back from the start, with the native controls from then on.
// prefers-reduced-motion: nothing moves until the visitor presses that button.
const ASPECT = { vertical: 'aspect-[9/16]', square: 'aspect-square', landscape: 'aspect-video' } as const
const SIZE = { vertical: [540, 960], square: [540, 540], landscape: [960, 540] } as const

export function PresentationPlayer({ src, poster, label, soundLabel, format = 'vertical', compact = false, unfocusable = false, onListen, className }: {
  src: string
  poster: string
  label: string
  soundLabel: string
  /** The video's shape: the box keeps it before the file is loaded. */
  format?: keyof typeof ASPECT
  /** A round sound icon in the top corner, for the gallery's cards (a button at the bottom hid
   *  the caption of the landscape video, a labelled one covered the small cards). */
  compact?: boolean
  /** The gallery's second copy of its row, hidden from screen readers: its button is left out of
   *  the tab order (it still answers a click). */
  unfocusable?: boolean
  /** Called when the visitor turns the sound on (the gallery's row stops moving). */
  onListen?: () => void
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [withSound, setWithSound] = useState(false)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const observer = new IntersectionObserver(([entry]) => {
      if (still || !video.muted) return // the visitor's own playback is left alone
      if (entry.intersectionRatio >= 0.5) video.play().catch(() => {})
      else video.pause()
    }, { threshold: [0, 0.5] })
    observer.observe(video)
    return () => observer.disconnect()
  }, [])

  const listen = () => {
    const video = ref.current
    if (!video) return
    video.muted = false
    video.loop = false
    video.currentTime = 0
    setWithSound(true)
    onListen?.()
    video.play().catch(() => {})
  }

  return (
    <div className={cn('relative', className)}>
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        controls={withSound}
        width={SIZE[format][0]}
        height={SIZE[format][1]}
        aria-label={label}
        className={cn(
          'block w-full bg-as-ink object-cover',
          // The gallery's cards stand on a showroom floor (VideoStrip), lifted off it by a shadow.
          // No mirrored reflection: it showed the caption burnt into the video upside down.
          compact
            ? 'rounded-xl ring-1 ring-as-cream/15 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.9)]'
            : 'rounded-card ring-1 ring-as-cream/20',
          ASPECT[format],
        )}
      />
      {!withSound && (compact ? (
        <button
          type="button"
          onClick={listen}
          tabIndex={unfocusable ? -1 : undefined}
          aria-label={soundLabel}
          title={soundLabel}
          className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-as-ink/70 text-as-cream ring-1 ring-as-cream/25 backdrop-blur-sm transition-colors hover:bg-as-ink"
        >
          <Volume2 className="h-5 w-5" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={listen}
          className="btn btn-primary absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap shadow-lg"
        >
          <Volume2 className="h-5 w-5" aria-hidden />
          {soundLabel}
        </button>
      ))}
    </div>
  )
}
