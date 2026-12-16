'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { fr } from '@/lib/typo'
import { useTr } from '@/i18n/tr'

// A render annotated the way Florelis annotates its sketches (ported 14/12/2026): a numbered amber
// disc on each thing worth noticing, a pen line from it to a white label from lg up, a numbered
// legend below lg, where the labels would cover the car. A button swaps in the original photo.
// Each note must name what can really be seen on the picture.
//
// Coordinates are percentages of the picture (4:3, the renders' format). `labelAt` is where the
// label's left edge sits, vertically centred there; without it the label sits beside the disc.
export interface Note { x: number; y: number; label: string; labelAt?: [number, number] }

interface Picture { src: string; srcSet?: string }

export function Annotated({ src, srcSet, before, alt, beforeAlt, notes, sizes, className }: Picture & {
  before: Picture
  alt: string
  beforeAlt: string
  notes: Note[]
  sizes: string
  className?: string
}) {
  const tr = useTr()
  const [showBefore, setShowBefore] = useState(false)
  const shown = showBefore ? before : { src, srcSet }
  const labelPos = (n: Note): [number, number] => n.labelAt ?? [n.x < 60 ? n.x + 4 : n.x - 26, n.y]

  return (
    <figure className={className}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-img bg-as-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={shown.src}
          src={shown.src}
          srcSet={shown.srcSet}
          sizes={sizes}
          alt={showBefore ? beforeAlt : alt}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {!showBefore && (
          <>
            {/* Pen lines, from lg up where the labels fit. */}
            <svg viewBox="0 0 100 75" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" aria-hidden>
              {notes.map((n, i) => {
                const [lx, ly] = labelPos(n)
                return <line key={i} x1={n.x} y1={n.y * 0.75} x2={lx} y2={ly * 0.75} stroke="#fff" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
              })}
            </svg>
            {notes.map((n, i) => {
              const [lx, ly] = labelPos(n)
              return (
                <p key={`l${i}`} aria-hidden
                  className="absolute hidden max-w-[24%] -translate-y-1/2 rounded-[3px] bg-white px-2 py-1 text-[13px] font-semibold leading-snug text-as-ink shadow-[0_1px_4px_rgba(0,0,0,0.25)] lg:block"
                  style={{ left: `${lx}%`, top: `${ly}%` }}>
                  {fr(n.label)}
                </p>
              )
            })}
            {notes.map((n, i) => (
              <span key={`m${i}`} aria-hidden
                className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-as-action text-[12px] font-bold text-as-ink shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
                style={{ left: `${n.x}%`, top: `${n.y}%` }}>
                {i + 1}
              </span>
            ))}
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {/* The notes as text for everyone (screen readers included); shown as a legend below lg. */}
        <ol className={cn('grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm text-as-ink sm:grid-cols-2', 'lg:sr-only')}>
          {notes.map((n, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-as-action text-[11px] font-bold text-as-ink" aria-hidden>{i + 1}</span>
              {fr(n.label)}
            </li>
          ))}
        </ol>
        <button type="button" aria-pressed={showBefore} onClick={() => setShowBefore(v => !v)}
          className="ml-auto min-h-11 shrink-0 rounded-card border border-as-ink px-4 text-sm font-semibold text-as-ink transition-colors hover:bg-as-ink hover:text-as-cream">
          {showBefore ? tr('Voir le rendu') : tr("Voir la photo d'origine")}
        </button>
      </div>
    </figure>
  )
}
