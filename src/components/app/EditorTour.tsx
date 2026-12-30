'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'
import { useDialog } from '@/lib/use-dialog'

// The editor's guided tour, ported from Florelis: a few bubbles, each pointing at the real part of
// the editor it explains, with « Suivant » and « Passer » always in sight. Shown once to an account
// that has never rendered anything, and again on demand. A step whose part of the page is missing
// is left out; a step without a target is a card in the middle of the screen.

const PAD = 6
const GAP = 12
const MARGIN = 12
const WIDTH = 360
const VEIL = 'rgba(15,17,20,0.6)'

function findTarget(selector?: string): HTMLElement | null {
  if (!selector) return null
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

export function EditorTour({ onEnd }: { onEnd: () => void }) {
  const tr = useTr()
  const [steps] = useState(() => [
    { id: 'welcome', target: undefined, title: tr('Bienvenue dans VirtuAuto'), body: tr('Trois gestes suffisent : vos photos, un décor, et c’est parti. On vous montre en 30 secondes.') },
    { id: 'photos', target: '[data-tour="photos"]', title: tr('1. Vos photos'), body: tr('Déposez toutes les photos du véhicule, jusqu’à 20. Pas de photo sous la main ? Essayez avec la photo d’exemple.') },
    { id: 'background', target: '[data-tour="background"]', title: tr('2. Le décor'), body: tr('Choisissez un décor, ou importez la photo de votre propre showroom.') },
    { id: 'logo', target: '[data-tour="logo"]', title: tr('Votre logo'), body: tr('Ajouté une fois dans le kit de marque, il se pose sur chaque rendu, dans le coin de votre choix.') },
    { id: 'generate', target: '[data-tour="generate"]', title: tr('3. Le rendu'), body: tr('Un clic, 30 à 90 secondes. Ensuite, retouchez d’une phrase et téléchargez.') },
  ].filter(s => !s.target || findTarget(s.target)))
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [phone, setPhone] = useState(false)
  const primaryRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const step = steps[index]
  const last = index === steps.length - 1
  const next = useCallback(() => (last ? onEnd() : setIndex(i => i + 1)), [last, onEnd])

  // Brings the step's part of the page into view, then follows it while the page settles and on
  // every scroll or resize.
  useLayoutEffect(() => {
    const isPhone = window.innerWidth < 640
    setPhone(isPhone)
    const el = findTarget(step.target)
    if (!el) { setRect(null); return }
    const previousMargin = el.style.scrollMarginTop
    el.style.scrollMarginTop = '96px'
    el.scrollIntoView({ behavior: 'smooth', block: isPhone ? 'start' : 'center' })
    let frame = 0
    const measure = () => setRect(el.getBoundingClientRect())
    const loop = () => { measure(); frame = window.requestAnimationFrame(loop) }
    loop()
    // Measured every frame for a second (the smooth scroll), then on events only.
    const stop = window.setTimeout(() => window.cancelAnimationFrame(frame), 1000)
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(stop)
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
      el.style.scrollMarginTop = previousMargin
    }
  }, [step])

  useDialog(dialogRef, onEnd)
  // After useDialog, which looks for where the focus was.
  useEffect(() => { primaryRef.current?.focus({ preventScroll: true }) }, [index])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') setIndex(i => Math.max(0, i - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next])

  // A tall part is shown by its top only, so the bubble still has room.
  const spot = rect && step.target
    ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: Math.min(rect.height, window.innerHeight * (phone ? 0.4 : 0.55)) + PAD * 2 }
    : null

  let bubble: React.CSSProperties | undefined
  if (!phone && !spot) bubble = { width: WIDTH }
  if (!phone && spot) {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = Math.max(MARGIN, Math.min(spot.left, vw - WIDTH - MARGIN))
    const below = spot.top + spot.height + GAP
    if (vh - below >= 230) bubble = { top: below, left, width: WIDTH }
    else if (spot.top - GAP >= 230) bubble = { bottom: vh - spot.top + GAP, left, width: WIDTH }
    // Neither below nor above: beside it, on the side that has room.
    else bubble = {
      top: Math.max(MARGIN, Math.min(spot.top, vh - 260)),
      left: spot.left - WIDTH - GAP >= MARGIN ? spot.left - WIDTH - GAP : Math.min(spot.left + spot.width + GAP, vw - WIDTH - MARGIN),
      width: WIDTH,
    }
  }

  return (
    <div className="fixed inset-0 z-[110]" data-editor-tour={step.id}>
      {spot
        ? <div aria-hidden className="absolute rounded-card ring-2 ring-white/80 pointer-events-none" style={{ ...spot, boxShadow: `0 0 0 9999px ${VEIL}` }} />
        : <div aria-hidden className="absolute inset-0" style={{ background: VEIL }} />}
      <div
        ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="editor-tour-title" aria-describedby="editor-tour-body"
        style={bubble}
        className={cn(
          'absolute bg-white rounded-card shadow-card p-5 max-h-[calc(100dvh-24px)] overflow-y-auto',
          phone ? (spot && spot.top + spot.height / 2 > window.innerHeight / 2 ? 'inset-x-3 top-3' : 'inset-x-3 bottom-3') : !spot && 'inset-0 m-auto h-fit',
        )}
      >
        <div className="flex items-start gap-3">
          <p className="flex-1 text-sm font-semibold tabular-nums text-as-amber">{index + 1} / {steps.length}</p>
          <button type="button" onClick={onEnd} aria-label={tr('Fermer')} className="-m-2 grid place-items-center w-10 h-10 rounded-card text-charcoal/45 hover:text-charcoal hover:bg-charcoal/[0.05]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <h2 id="editor-tour-title" className="mt-1 font-display font-bold text-xl leading-tight text-charcoal">{step.title}</h2>
        <p id="editor-tour-body" className="mt-2 text-[15px] leading-relaxed text-charcoal/65">{step.body}</p>
        <div className="mt-5 flex items-center gap-2">
          <button type="button" onClick={onEnd} className="mr-auto min-h-11 px-1 text-sm text-as-muted hover:text-as-ink underline underline-offset-2">{tr('Passer')}</button>
          {index > 0 && (
            <button type="button" onClick={() => setIndex(i => i - 1)} className="min-h-11 px-4 rounded-card border border-charcoal/15 text-sm font-medium text-charcoal/60 hover:text-charcoal">{tr('Précédent')}</button>
          )}
          <button ref={primaryRef} type="button" onClick={next}
            className="min-h-11 px-5 rounded-card bg-as-action hover:bg-as-action-hover text-sm font-semibold text-as-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2">
            {last ? tr('C’est parti') : tr('Suivant')}
          </button>
        </div>
      </div>
    </div>
  )
}
