'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import { useTr } from '@/i18n/tr'
import type { CarBackground } from '@/lib/carBackgrounds'
import { cn } from '@/lib/utils'

// The editor's decors seen full screen, to judge one before choosing it (Benoit, 2026-12-29): the
// decor's own picture at full size, zoomed by a click or a tap, the mouse wheel, a pinch or the
// buttons, and moved by dragging once zoomed. The arrows go through the other decors.

const MAX = 4
const STEP = 2.5
/** A press that moves less than this is a click, not a drag. */
const CLICK_PX = 6

interface View { scale: number; x: number; y: number }
const FIT: View = { scale: 1, x: 0, y: 0 }

/** Zoomed in, the picture is never dragged off the stage. */
function clamp(v: View, box: DOMRect): View {
  const mx = ((v.scale - 1) * box.width) / 2
  const my = ((v.scale - 1) * box.height) / 2
  return { scale: v.scale, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) }
}

export function DecorZoom({ decors, index, selected, onIndex, onChoose, onClose }: {
  decors: readonly CarBackground[]
  index: number
  selected: string
  onIndex: (index: number) => void
  onChoose: (slug: CarBackground['slug']) => void
  onClose: () => void
}) {
  const tr = useTr()
  const decor = decors[index]
  const [view, setView] = useState<View>(FIT)
  // While a finger or the mouse holds the picture, it follows without easing.
  const [holding, setHolding] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ moved: number; pinch: number | null }>({ moved: 0, pinch: null })

  // A zoom of `factor` around a point of the stage (client coordinates), that point staying put.
  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const box = stage.current?.getBoundingClientRect()
    setView(v => {
      const scale = Math.min(MAX, Math.max(1, v.scale * factor))
      if (scale === 1 || !box) return { scale, x: 0, y: 0 }
      const px = clientX === undefined ? 0 : clientX - (box.left + box.width / 2)
      const py = clientY === undefined ? 0 : clientY - (box.top + box.height / 2)
      const k = scale / v.scale
      return clamp({ scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, box)
    })
  }, [])

  const go = useCallback((delta: number) => onIndex((index + delta + decors.length) % decors.length), [index, decors.length, onIndex])

  // Each decor opens whole.
  useEffect(() => setView(FIT), [index])

  // Keys, the page kept still behind, and the focus given back where it was.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    dialog.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === '+' || e.key === '=') zoomAt(1.5)
      else if (e.key === '-') zoomAt(1 / 1.5)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose, zoomAt])

  // The wheel zooms the picture, not the page (a passive React listener could not stop it).
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomAt(Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) gesture.current = { moved: 0, pinch: null }
    setHolding(true)
  }
  const move = (e: React.PointerEvent) => {
    const last = pointers.current.get(e.pointerId)
    if (!last) return
    const now = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, now)
    const box = stage.current?.getBoundingClientRect()
    if (!box) return
    if (pointers.current.size === 2) {
      // Two fingers: the picture grows as they part, around the point between them.
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const was = gesture.current.pinch
      gesture.current = { moved: CLICK_PX, pinch: dist }
      if (was) zoomAt(dist / was, (a.x + b.x) / 2, (a.y + b.y) / 2)
      return
    }
    const dx = now.x - last.x
    const dy = now.y - last.y
    gesture.current.moved += Math.abs(dx) + Math.abs(dy)
    setView(v => (v.scale > 1 ? clamp({ ...v, x: v.x + dx, y: v.y + dy }, box) : v))
  }
  const up = (e: React.PointerEvent) => {
    const wasOne = pointers.current.size === 1
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) gesture.current.pinch = null
    if (pointers.current.size === 0) setHolding(false)
    // A click: zoom in where it fell, or back to the whole picture.
    if (wasOne && gesture.current.moved < CLICK_PX && e.type === 'pointerup') {
      if (view.scale > 1) setView(FIT)
      else zoomAt(STEP, e.clientX, e.clientY)
    }
  }

  if (!decor) return null
  const chosen = selected === decor.slug
  const button = 'w-10 h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.1] flex items-center justify-center text-as-cream disabled:opacity-40 transition-colors'

  // Above the cookie banner (z-100), which would hide its buttons; below the guided tour (z-110).
  return (
    <div className="on-ink fixed inset-0 z-[105] bg-charcoal-900/95 backdrop-blur-sm" onClick={onClose}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={tr('{0} en grand', [tr(decor.name)])}
        tabIndex={-1}
        data-decor-zoom={decor.slug}
        className="flex h-full flex-col outline-none"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-base font-semibold text-as-cream">{tr(decor.name)}</p>
            <p className="text-[13px] text-as-cream/75">{tr(decor.desc)}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" className={button} onClick={() => zoomAt(1 / 1.5)} disabled={view.scale <= 1} aria-label={tr('Dézoomer')}>
              <Minus className="w-4 h-4" strokeWidth={2.25} />
            </button>
            <span className="w-12 text-center text-[13px] tabular-nums text-as-cream/80" aria-live="polite">{Math.round(view.scale * 100)} %</span>
            <button type="button" className={button} onClick={() => zoomAt(1.5)} disabled={view.scale >= MAX} aria-label={tr('Zoomer')}>
              <Plus className="w-4 h-4" strokeWidth={2.25} />
            </button>
            <button type="button" className={cn(button, 'ml-2')} onClick={onClose} aria-label={tr('Fermer')}>
              <X className="w-4 h-4" strokeWidth={2.25} />
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 px-2 py-3 sm:px-16">
          <div
            ref={stage}
            className={cn('relative h-full w-full touch-none select-none overflow-hidden rounded-xl', view.scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in')}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            {/* The decor's own picture, full size: what the render starts from. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={decor.slug}
              src={decor.image}
              alt={tr(decor.desc)}
              draggable={false}
              className="absolute inset-0 h-full w-full object-contain"
              style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, transition: holding ? 'none' : 'transform 160ms ease-out' }}
            />
          </div>
          <button type="button" className={cn(button, 'absolute left-3 top-1/2 -translate-y-1/2 max-sm:hidden')} onClick={() => go(-1)} aria-label={tr('Décor précédent')}>
            <ChevronLeft className="w-5 h-5" strokeWidth={2} />
          </button>
          <button type="button" className={cn(button, 'absolute right-3 top-1/2 -translate-y-1/2 max-sm:hidden')} onClick={() => go(1)} aria-label={tr('Décor suivant')}>
            <ChevronRight className="w-5 h-5" strokeWidth={2} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pb-4 sm:px-6">
          <div className="flex items-center gap-2 sm:hidden">
            <button type="button" className={button} onClick={() => go(-1)} aria-label={tr('Décor précédent')}>
              <ChevronLeft className="w-5 h-5" strokeWidth={2} />
            </button>
            <button type="button" className={button} onClick={() => go(1)} aria-label={tr('Décor suivant')}>
              <ChevronRight className="w-5 h-5" strokeWidth={2} />
            </button>
          </div>
          <p className="text-xs text-as-cream/70 max-sm:hidden">{tr('Cliquez sur l’image ou utilisez la molette pour zoomer, puis faites-la glisser.')}</p>
          <button
            type="button"
            onClick={() => onChoose(decor.slug)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-as-action px-4 py-2.5 text-sm font-semibold text-as-ink hover:bg-as-action-hover"
          >
            {chosen && <Check className="w-4 h-4" strokeWidth={2.5} />}
            {chosen ? tr('Fond choisi') : tr('Choisir ce fond')}
          </button>
        </div>
      </div>
    </div>
  )
}
