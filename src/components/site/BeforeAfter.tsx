'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'

export interface Picture {
  src: string
  srcSet?: string
  alt: string
}

// A picture that is replaced without a blank frame: the new file loads invisibly over the one on
// screen, then takes its place (same URL, now cached).
function useSwap(pic: Picture) {
  const [shown, setShown] = useState(pic)
  const [pending, setPending] = useState<Picture | null>(null)
  const latest = useRef(pic)
  latest.current = pic
  useEffect(() => {
    if (pic.src === shown.src) { setPending(null); return }
    setPending(latest.current)
  }, [pic.src, shown.src])
  const commit = useCallback((p: Picture) => { setShown(p); setPending(null) }, [])
  return { shown, pending, commit }
}

/**
 * The photo and its render, one over the other, with a handle to drag between them (mouse, touch,
 * keyboard). Both pictures are shown whole: nothing is cropped, relit or composited here.
 * Vertical swipes keep scrolling the page on a phone (touch-action: pan-y).
 */
export function BeforeAfter({
  before,
  after,
  sizes,
  priority = false,
  sweep = false,
  beforeLabel,
  afterLabel,
  className,
  pictureClassName,
  beforeLabelClassName,
  rest = 0.5,
  rounded = 'rounded-img',
}: {
  before: Picture
  after: Picture
  sizes: string
  priority?: boolean
  /** Sweep the handle once when the comparator first comes into view, to show that it moves. */
  sweep?: boolean
  beforeLabel?: string
  afterLabel?: string
  className?: string
  /** On the two pictures only, not on the handle or the labels (the home hero fades their edges). */
  pictureClassName?: string
  /** Moves the photo's label, where something lies over the corner. */
  beforeLabelClassName?: string
  /** Where the handle starts and comes back to, from 0 (render only) to 1 (photo only). */
  rest?: number
  rounded?: string
}) {
  const tr = useTr()
  const [pos, setPos] = useState(rest)
  const frame = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const touched = useRef(false)
  const b = useSwap(before)
  const a = useSwap(after)

  const fromPointer = useCallback((clientX: number) => {
    const r = frame.current?.getBoundingClientRect()
    if (!r || r.width === 0) return
    setPos(Math.min(1, Math.max(0, (clientX - r.left) / r.width)))
  }, [])

  useEffect(() => {
    const el = frame.current
    if (!sweep || !el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const step = (now: number) => {
        if (touched.current) return
        const k = Math.min(1, (now - t0) / 1800)
        setPos(rest + 0.3 * Math.sin(Math.PI * 2 * k) * (1 - k))
        if (k < 1) raf = requestAnimationFrame(step)
        else setPos(rest)
      }
      // A short pause first: the visitor sees both halves before anything moves.
      window.setTimeout(() => { raf = requestAnimationFrame(step) }, 500)
    }, { threshold: 0.6 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [sweep, rest])

  const onKey = (e: React.KeyboardEvent) => {
    const stepSize = e.shiftKey ? 0.2 : 0.05
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setPos(p => Math.max(0, p - stepSize))
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setPos(p => Math.min(1, p + stepSize))
    else if (e.key === 'Home') setPos(0)
    else if (e.key === 'End') setPos(1)
    else return
    touched.current = true
    e.preventDefault()
  }

  const percent = Math.round(pos * 100)
  const img = (pic: Picture, { key, ...extra }: React.ImgHTMLAttributes<HTMLImageElement> & { key?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      key={key}
      src={pic.src}
      srcSet={pic.srcSet}
      sizes={sizes}
      draggable={false}
      decoding="async"
      width={2000}
      height={1500}
      {...extra}
    />
  )

  return (
    <div
      ref={frame}
      className={cn('relative aspect-[4/3] w-full cursor-ew-resize select-none overflow-hidden bg-as-line', rounded, className)}
      style={{ touchAction: 'pan-y' }}
      onPointerDown={e => {
        touched.current = true
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        fromPointer(e.clientX)
      }}
      onPointerMove={e => { if (dragging.current) fromPointer(e.clientX) }}
      onPointerUp={() => { dragging.current = false }}
      onPointerCancel={() => { dragging.current = false }}
    >
      {/* The render underneath; the photo on top, clipped to the left of the handle. */}
      <div className={cn('absolute inset-0', pictureClassName)}>
      {img(a.shown, { alt: a.shown.alt, className: 'absolute inset-0 h-full w-full object-cover', fetchPriority: priority ? 'high' : 'auto', loading: priority ? 'eager' : 'lazy' })}
      {a.pending && img(a.pending, { key: a.pending.src, alt: '', 'aria-hidden': true, onLoad: () => a.commit(a.pending!), className: 'absolute inset-0 h-full w-full object-cover opacity-0' })}
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos * 100}% 0 0)` }}>
        {img(b.shown, { alt: b.shown.alt, className: 'absolute inset-0 h-full w-full object-cover', fetchPriority: priority ? 'high' : 'auto', loading: priority ? 'eager' : 'lazy' })}
        {b.pending && img(b.pending, { key: b.pending.src, alt: '', 'aria-hidden': true, onLoad: () => b.commit(b.pending!), className: 'absolute inset-0 h-full w-full object-cover opacity-0' })}
      </div>
      </div>

      <span
        className={cn('pointer-events-none absolute left-3 top-3 rounded-img bg-as-ink/85 px-2.5 py-1 text-xs font-semibold text-as-cream transition-opacity duration-200', beforeLabelClassName)}
        style={{ opacity: pos > 0.2 ? 1 : 0 }}
      >
        {beforeLabel ?? tr("Photo d'origine")}
      </span>
      <span
        className="pointer-events-none absolute right-3 top-3 rounded-img bg-as-action px-2.5 py-1 text-xs font-semibold text-as-ink transition-opacity duration-200"
        style={{ opacity: pos < 0.8 ? 1 : 0 }}
      >
        {afterLabel ?? tr('Rendu VirtuAuto')}
      </span>

      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_10px_rgba(0,0,0,0.45)]" style={{ left: `${pos * 100}%` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={tr("Comparer la photo d'origine et le rendu")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={tr("{0} % de la photo d'origine visible", [percent])}
        onKeyDown={onKey}
        className="absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-as-ink shadow-[0_4px_16px_rgba(0,0,0,0.35)] outline-none ring-as-action ring-offset-2 ring-offset-as-ink focus-visible:ring-[3px]"
        style={{ left: `${pos * 100}%` }}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
          <path d="M7.5 5 2.5 10l5 5V5Zm5 0v10l5-5-5-5Z" />
        </svg>
      </div>
    </div>
  )
}
