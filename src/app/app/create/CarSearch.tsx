'use client'

import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Loader2, Plus, Search } from 'lucide-react'
import { Select } from '@/components/app/Select'
import { useTr } from '@/i18n/tr'
import { MAKES } from '@/lib/vehicle-catalog'
import { FUELS, GEARBOXES, plain, searchCars, type FoundCar, type OwnCar } from '@/lib/vehicle-search'
import { cn } from '@/lib/utils'
import { FIELD, PRIMARY } from '../video/VideoClient'

const BLANK = { make: '', model: '', year: '', engine: '', fuel: '', gearbox: '' }

/** The car, found by its name in one field; one that is missing is added once, for good. */
export function CarSearch({ own, adding: isAdding, onAdding, onOwn, onPick }: { own: OwnCar[]; adding: boolean; onAdding: (adding: boolean) => void; onOwn: (car: OwnCar) => void; onPick: (car: FoundCar) => void }) {
  const tr = useTr()
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [form, setForm] = useState(BLANK)
  const adding = isAdding ? form : null
  const setAdding = (next: typeof BLANK | null) => { if (next) setForm(next); onAdding(!!next) }
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const found = useMemo(() => searchCars(query, own), [query, own])
  const asked = plain(query).length > 1

  const pick = (car: FoundCar) => { setOpen(false); setQuery(''); onPick(car) }
  const startAdding = () => {
    // What was typed starts the form: the make when it is one, the rest as the model.
    const words = query.trim()
    const make = [...MAKES].sort((a, b) => b.length - a.length).find(m => plain(words) === plain(m) || plain(words).startsWith(`${plain(m)} `))
    const rest = make ? words.split(/\s+/).slice(make.split(/[\s-]+/).length).join(' ') : words
    const year = /(?:^|\s)((?:19|20)\d\d)$/.exec(rest)?.[1] ?? ''
    setAdding({ ...BLANK, make: make ?? '', model: (year ? rest.slice(0, -4) : rest).trim(), year })
    setOpen(false)
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false)
    if (!open || !asked) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(found.length, i + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
    if (e.key === 'Enter') { e.preventDefault(); if (found[active]) pick(found[active]); else startAdding() }
  }
  const add = async () => {
    if (!adding || saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/car-models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(adding) })
      const data = await res.json().catch(() => null) as { car?: OwnCar; error?: string } | null
      if (!res.ok || !data?.car) { setError(tr(data?.error ?? 'Le modèle n’a pas pu être ajouté. Réessayez.')); return }
      onOwn(data.car)
      setAdding(null)
      const year = Number(adding.year)
      pick({ make: data.car.make, model: data.car.model, from: year, to: null, year, own: { ...data.car, year } })
    } catch {
      setError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setSaving(false)
    }
  }

  if (adding) {
    const set = (patch: Partial<typeof BLANK>) => setAdding({ ...adding, ...patch })
    return (
      <div role="group" aria-label={tr('Ajouter ce modèle')} className="rounded-xl bg-as-cream p-4">
        <p className="font-semibold">{tr('Ajouter ce modèle')}</p>
        <p className="mb-3 text-sm text-as-muted">{tr('Il sera proposé la prochaine fois à votre garage.')}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-medium">{tr('Marque')}<input list={`${id}-makes`} value={adding.make} maxLength={40} onChange={e => set({ make: e.target.value })} className={cn(FIELD, 'mt-1.5 bg-white')} /></label>
          <datalist id={`${id}-makes`}>{MAKES.map(m => <option key={m} value={m} />)}</datalist>
          <label className="text-sm font-medium">{tr('Modèle')}<input value={adding.model} maxLength={40} onChange={e => set({ model: e.target.value })} className={cn(FIELD, 'mt-1.5 bg-white')} /></label>
          <label className="text-sm font-medium">{tr('Année')}<input value={adding.year} inputMode="numeric" maxLength={4} onChange={e => set({ year: e.target.value.replace(/\D/g, '') })} className={cn(FIELD, 'mt-1.5 bg-white')} /></label>
          <label className="text-sm font-medium">{tr('Motorisation')}<input value={adding.engine} maxLength={60} onChange={e => set({ engine: e.target.value })} className={cn(FIELD, 'mt-1.5 bg-white')} /></label>
          <label className="text-sm font-medium">{tr('Carburant')}<Select label={tr('Carburant')} value={adding.fuel} onChange={fuel => set({ fuel })} groups={[{ options: [{ value: '', label: tr('Non précisé') }, ...FUELS.map(v => ({ value: v, label: tr(v) }))] }]} className="mt-1.5 [&>button]:bg-white" /></label>
          <label className="text-sm font-medium">{tr('Boîte')}<Select label={tr('Boîte')} value={adding.gearbox} onChange={gearbox => set({ gearbox })} groups={[{ options: [{ value: '', label: tr('Non précisé') }, ...GEARBOXES.map(v => ({ value: v, label: tr(v) }))] }]} className="mt-1.5 [&>button]:bg-white" /></label>
        </div>
        {error && <p role="alert" className="mt-2 text-sm font-medium text-rose-700">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => void add()} disabled={saving || !adding.make.trim() || !adding.model.trim() || adding.year.length !== 4} className={PRIMARY}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Ajouter')}</button>
          <button type="button" onClick={() => { setAdding(null); setError(null) }} className="min-h-11 px-3 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Annuler')}</button>
        </div>
      </div>
    )
  }

  const option = (i: number) => cn('flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm', i === active && 'bg-as-cream')
  return (
    <div className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <label htmlFor={id} className="text-sm font-medium">{tr('Modèle de la voiture')}</label>
      <div className="relative mt-1.5">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-as-muted" />
        <input
          id={id} role="combobox" aria-expanded={open && asked} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && asked ? `${id}-${active}` : undefined}
          value={query} maxLength={60} autoComplete="off" placeholder={tr('Clio 2019, 308, BMW Série 3…')}
          onChange={e => { setQuery(e.target.value); setActive(0); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={keys} className={cn(FIELD, 'pl-9')}
        />
      </div>
      {open && asked && (
        <ul id={`${id}-list`} role="listbox" aria-label={tr('Modèle de la voiture')} className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-as-line bg-white shadow-lg">
          {found.map((c, i) => (
            <li key={`${c.make}|${c.model}|${c.own?.engine ?? ''}|${c.own ? 'own' : ''}`} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseDown={e => e.preventDefault()} onClick={() => pick(c)} onMouseEnter={() => setActive(i)} className={option(i)}>
              <span><span className="font-semibold">{c.make} {c.model}</span>{c.own?.engine && <span className="text-as-muted"> {c.own.engine}</span>}</span>
              <span className="shrink-0 text-xs tabular-nums text-as-muted">{c.own ? tr('Ajoutée par vous') : c.year ?? (c.to ? `${c.from} – ${c.to}` : tr('depuis {0}', [c.from]))}</span>
            </li>
          ))}
          <li id={`${id}-${found.length}`} role="option" aria-selected={active === found.length} onMouseDown={e => e.preventDefault()} onClick={startAdding} onMouseEnter={() => setActive(found.length)} className={cn(option(found.length), 'border-t border-as-line font-semibold text-as-amber')}>
            <span className="flex items-center gap-2"><Plus className="h-4 w-4" />{tr('Ajouter ce modèle')}</span>
          </li>
        </ul>
      )}
    </div>
  )
}
