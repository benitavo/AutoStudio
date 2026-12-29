'use client'

import { useMemo } from 'react'
import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'
import { COMMON_MAKES, MAKES, modelsOf, OTHER, otherYears, yearsOf } from '@/lib/vehicle-catalog'

export interface CarChoice { make: string; otherMake: string; model: string; otherModel: string; year: string }
export const NO_CHOICE: CarChoice = { make: '', otherMake: '', model: '', otherModel: '', year: '' }

export const FIELD = 'h-11 w-full rounded-xl border border-as-line bg-as-cream px-3 text-base sm:text-sm text-as-ink focus:border-accent-400 focus:bg-white focus:outline-none disabled:opacity-50'
export const LABEL = 'mb-1.5 block text-sm font-medium text-as-ink'

export const chosen = (c: CarChoice) => ({
  make: (c.make === OTHER ? c.otherMake : c.make).trim(),
  model: (c.make === OTHER || c.model === OTHER ? c.otherModel : c.model).trim(),
  year: Number(c.year) || null,
})

/** The makes, the usual ones first, then the whole list, where they are found again in their place. */
export function MakeOptions() {
  const tr = useTr()
  return (
    <>
      <option value="">{tr('Choisir')}</option>
      <optgroup label={tr('Marques courantes')}>{COMMON_MAKES.map(m => <option key={m}>{m}</option>)}</optgroup>
      <optgroup label={tr('Toutes les marques')}>{MAKES.map(m => <option key={m}>{m}</option>)}</optgroup>
      <option value={OTHER}>{tr('Autre marque')}</option>
    </>
  )
}

/** The years the model was sold, then the others. */
export function YearOptions({ make, model }: { make: string; model: string }) {
  const tr = useTr()
  const others = otherYears(make, model)
  return (
    <>
      <option value="">{tr('Choisir')}</option>
      {yearsOf(make, model).map(y => <option key={y}>{y}</option>)}
      {others.length > 0 && <optgroup label={tr('Autres années')}>{others.map(y => <option key={y}>{y}</option>)}</optgroup>}
    </>
  )
}

/** Make, model and year, from the catalogue or typed under « Autre ». */
export function CarFields({ value, onChange, disabled }: { value: CarChoice; onChange: (next: CarChoice) => void; disabled?: boolean }) {
  const tr = useTr()
  const models = useMemo(() => modelsOf(value.make), [value.make])
  return (
    <>
      <div className="col-span-2">
        <label htmlFor="car-make" className={LABEL}>{tr('Marque')}</label>
        <select id="car-make" value={value.make} disabled={disabled} onChange={e => onChange({ ...NO_CHOICE, make: e.target.value })} className={FIELD}>
          <MakeOptions />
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
          <YearOptions make={value.make} model={value.model} />
        </select>
      </div>
    </>
  )
}
