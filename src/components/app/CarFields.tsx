'use client'

import { useMemo } from 'react'
import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'
import { MAKES, modelsOf, OTHER, yearsOf } from '@/lib/vehicle-catalog'

export interface CarChoice { make: string; otherMake: string; model: string; otherModel: string; year: string }
export const NO_CHOICE: CarChoice = { make: '', otherMake: '', model: '', otherModel: '', year: '' }

export const FIELD = 'h-11 w-full rounded-xl border border-as-line bg-as-cream px-3 text-base sm:text-sm text-as-ink focus:border-accent-400 focus:bg-white focus:outline-none disabled:opacity-50'
export const LABEL = 'mb-1.5 block text-sm font-medium text-as-ink'

export const chosen = (c: CarChoice) => ({
  make: (c.make === OTHER ? c.otherMake : c.make).trim(),
  model: (c.make === OTHER || c.model === OTHER ? c.otherModel : c.model).trim(),
  year: Number(c.year) || null,
})

/** Make, model and year, from the catalogue or typed under « Autre ». */
export function CarFields({ value, onChange, disabled }: { value: CarChoice; onChange: (next: CarChoice) => void; disabled?: boolean }) {
  const tr = useTr()
  const models = useMemo(() => modelsOf(value.make), [value.make])
  const years = useMemo(() => yearsOf(value.make, value.model), [value.make, value.model])
  return (
    <>
      <div className="col-span-2">
        <label htmlFor="car-make" className={LABEL}>{tr('Marque')}</label>
        <select id="car-make" value={value.make} disabled={disabled} onChange={e => onChange({ ...NO_CHOICE, make: e.target.value })} className={FIELD}>
          <option value="">{tr('Choisir')}</option>
          {MAKES.map(m => <option key={m}>{m}</option>)}
          <option value={OTHER}>{tr('Autre marque')}</option>
        </select>
        {value.make === OTHER && <input value={value.otherMake} maxLength={40} disabled={disabled} onChange={e => onChange({ ...value, otherMake: e.target.value })} aria-label={tr('Autre marque')} placeholder={tr('Autre marque')} className={cn(FIELD, 'mt-2')} />}
      </div>
      <div>
        <label htmlFor={value.make === OTHER ? 'car-other-model' : 'car-model'} className={LABEL}>{tr('Modèle')}</label>
        {value.make !== OTHER && (
          <select id="car-model" value={value.model} disabled={disabled || !value.make} onChange={e => onChange({ ...value, model: e.target.value, otherModel: '', year: '' })} className={FIELD}>
            <option value="">{tr('Choisir')}</option>
            {models.map(m => <option key={m.name}>{m.name}</option>)}
            <option value={OTHER}>{tr('Autre modèle')}</option>
          </select>
        )}
        {(value.make === OTHER || value.model === OTHER) && <input id="car-other-model" value={value.otherModel} maxLength={40} disabled={disabled} onChange={e => onChange({ ...value, otherModel: e.target.value })} aria-label={tr('Autre modèle')} placeholder={tr('Autre modèle')} className={cn(FIELD, value.make !== OTHER && 'mt-2')} />}
      </div>
      <div>
        <label htmlFor="car-year" className={LABEL}>{tr('Année')}</label>
        <select id="car-year" value={value.year} disabled={disabled || (!value.model && value.make !== OTHER)} onChange={e => onChange({ ...value, year: e.target.value })} className={FIELD}>
          <option value="">{tr('Choisir')}</option>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
      </div>
    </>
  )
}
