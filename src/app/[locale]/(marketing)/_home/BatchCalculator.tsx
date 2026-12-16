'use client'

import { useId, useState } from 'react'
import { cn } from '@/lib/utils'
import { NOTE } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { useTr } from '@/i18n/tr'

// The time AutoStudio gives back, on the visitor's own numbers: the calculator only multiplies
// them, its assumption shown under the result.
/** The dealer's own time per vehicle with AutoStudio: import the photos, check the renders. */
const AUTOSTUDIO_MIN_PER_VEHICLE = 2

function Slider({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  const id = useId()
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm text-as-muted">{label}</label>
        <span className="text-lg font-semibold tabular-nums text-as-ink">
          {value} <span className="text-xs font-normal text-as-muted">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="mt-1 h-8 w-full accent-[#E0952A]"
      />
    </div>
  )
}

// One decimal under 10 hours, in the visitor's number format (a comma in French).
const hours = (n: number, intl: string) => new Intl.NumberFormat(intl, { maximumFractionDigits: n < 10 ? 1 : 0, minimumFractionDigits: n < 10 ? 1 : 0 }).format(n)

export function TimeCalculator() {
  const tr = useTr()
  const [vehicles, setVehicles] = useState(20)
  const [photos, setPhotos] = useState(5)
  const [minutes, setMinutes] = useState(5)

  const today = (vehicles * photos * minutes) / 60
  const withUs = (vehicles * AUTOSTUDIO_MIN_PER_VEHICLE) / 60
  const saved = Math.max(0, today - withUs)

  return (
    <div className="grid gap-8 rounded-card border border-as-line bg-as-surface p-6 sm:p-8 lg:grid-cols-2 lg:gap-12">
      <div>
        <h3 className="font-display text-[28px] font-extrabold leading-tight text-as-ink">{tr('Votre temps gagné')}</h3>
        <p className="mt-2 leading-relaxed text-as-muted">
          {fr(tr('Entrez vos chiffres : le calcul compare le temps passé aujourd\'hui sur vos photos (déplacer la voiture, détourer, retoucher) à celui d\'un lot AutoStudio.'))}
        </p>
        <div className="mt-6 flex flex-col gap-5">
          <Slider label={tr('Véhicules photographiés')} value={vehicles} min={1} max={150} unit={tr('par mois')} onChange={setVehicles} />
          <Slider label={tr('Photos extérieures')} value={photos} min={1} max={5} unit={tr('par véhicule')} onChange={setPhotos} />
          <Slider label={tr('Votre temps aujourd\'hui')} value={minutes} min={1} max={30} unit={tr('min par photo')} onChange={setMinutes} />
        </div>
      </div>
      <div className="on-ink flex flex-col justify-center rounded-card bg-as-ink p-6 text-as-cream sm:p-8">
        <dl className="flex flex-col gap-2 text-sm text-as-cream/80">
          <div className="flex justify-between gap-4"><dt>{tr('Aujourd\'hui')}</dt><dd className="tabular-nums">{tr('{0} h par mois', [hours(today, tr.intl)])}</dd></div>
          <div className="flex justify-between gap-4"><dt>{tr('Avec AutoStudio')}</dt><dd className="tabular-nums">{tr('{0} h par mois', [hours(withUs, tr.intl)])}</dd></div>
        </dl>
        <div className="mt-8 border-t border-as-cream/15 pt-6">
          <p className={cn(NOTE, 'text-as-sand')}>{tr('Temps gagné chaque mois')}</p>
          <p aria-live="polite" className="font-display mt-1 text-[clamp(3rem,6vw,4.5rem)] font-extrabold leading-none tabular-nums">{tr('{0} h', [hours(saved, tr.intl)])}</p>
          <p className="mt-3 text-xs leading-relaxed text-as-cream/70">
            {fr(tr('Hypothèse : {0} minutes de votre temps par véhicule avec AutoStudio (importer le lot, relire les rendus). Un calcul indicatif sur vos chiffres, pas une promesse.', [AUTOSTUDIO_MIN_PER_VEHICLE]))}
          </p>
        </div>
      </div>
    </div>
  )
}
