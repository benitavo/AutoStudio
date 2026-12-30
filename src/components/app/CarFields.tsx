'use client'

import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'
import { Select, type SelectGroup } from './Select'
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

type Tr = ReturnType<typeof useTr>
const plainOptions = (values: readonly (string | number)[]) => values.map(v => ({ value: String(v), label: String(v) }))

/** The makes, the usual ones first, then the others. */
export const makeGroups = (tr: Tr): SelectGroup[] => [
  { label: tr('Marques courantes'), options: plainOptions(COMMON_MAKES) },
  { label: tr('Toutes les marques'), options: plainOptions(MAKES.filter(m => !COMMON_MAKES.includes(m))) },
  { options: [{ value: OTHER, label: tr('Autre marque') }] },
]
export const modelGroups = (tr: Tr, make: string): SelectGroup[] => [{ options: [...plainOptions(modelsOf(make).map(m => m.name)), { value: OTHER, label: tr('Autre modèle') }] }]
/** The years the model was sold, then the others. */
export const yearGroups = (tr: Tr, make: string, model: string): SelectGroup[] => {
  const others = otherYears(make, model)
  return [{ options: plainOptions(yearsOf(make, model)) }, ...(others.length ? [{ label: tr('Autres années'), options: plainOptions(others) }] : [])]
}

/** Make, model and year, from the catalogue or typed under « Autre ». */
export function CarFields({ value, onChange, disabled }: { value: CarChoice; onChange: (next: CarChoice) => void; disabled?: boolean }) {
  const tr = useTr()
  return (
    <>
      <div className="col-span-2">
        <label htmlFor="car-make" className={LABEL}>{tr('Marque')}</label>
        <Select id="car-make" label={tr('Marque')} value={value.make} disabled={disabled} onChange={make => onChange({ ...NO_CHOICE, make })} groups={makeGroups(tr)} placeholder={tr('Choisir')} />
        {value.make === OTHER && <input value={value.otherMake} maxLength={40} disabled={disabled} onChange={e => onChange({ ...value, otherMake: e.target.value })} aria-label={tr('Autre marque')} placeholder={tr('Autre marque')} className={cn(FIELD, 'mt-2')} />}
      </div>
      <div>
        <label htmlFor={value.make === OTHER ? 'car-other-model' : 'car-model'} className={LABEL}>{tr('Modèle')}</label>
        {value.make !== OTHER && <Select id="car-model" label={tr('Modèle')} value={value.model} disabled={disabled || !value.make} onChange={model => onChange({ ...value, model, otherModel: '', year: '' })} groups={modelGroups(tr, value.make)} placeholder={tr('Choisir')} />}
        {(value.make === OTHER || value.model === OTHER) && <input id="car-other-model" value={value.otherModel} maxLength={40} disabled={disabled} onChange={e => onChange({ ...value, otherModel: e.target.value })} aria-label={tr('Autre modèle')} placeholder={tr('Autre modèle')} className={cn(FIELD, value.make !== OTHER && 'mt-2')} />}
      </div>
      <div>
        <label htmlFor="car-year" className={LABEL}>{tr('Année')}</label>
        <Select id="car-year" label={tr('Année')} value={value.year} disabled={disabled || (!value.model && value.make !== OTHER)} onChange={year => onChange({ ...value, year })} groups={yearGroups(tr, value.make, value.model)} placeholder={tr('Choisir')} />
      </div>
    </>
  )
}
