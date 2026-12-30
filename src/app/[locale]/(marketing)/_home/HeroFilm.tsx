'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

// The home hero's film: three cars that stay put while their rooms change (scripts/marketing/hero_film.py,
// made of real renders only, no text in it, so one file serves every language). It plays silent, and
// stops with its button (WCAG 2.2.2). prefers-reduced-motion: it waits for that button on its poster.
export function HeroFilm({ label, className, pictureClassName }: { label: string; className?: string; pictureClassName?: string }) {
  const tr = useTr()
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ref.current?.play().catch(() => {})
  }, [])

  const toggle = () => {
    const video = ref.current
    if (!video) return
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }

  return (
    <div className={cn('relative', className)}>
      <video
        ref={ref}
        src="/features/video/accueil.mp4"
        poster="/features/video/accueil.webp"
        muted
        loop
        playsInline
        preload="metadata"
        width={1280}
        height={960}
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className={cn('block aspect-[4/3] w-full object-cover', pictureClassName)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? tr('Arrêter le film') : tr('Lancer le film')}
        className="absolute bottom-[14%] left-5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-as-night/60 text-as-cream ring-1 ring-as-cream/25 transition-colors hover:bg-as-night lg:left-[22%]"
      >
        {playing ? <Pause className="h-4 w-4 fill-current" aria-hidden /> : <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden />}
      </button>
    </div>
  )
}
