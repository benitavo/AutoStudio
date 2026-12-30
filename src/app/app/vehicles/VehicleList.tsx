'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CarFront, Loader2, MessageCircle, Plus } from 'lucide-react'
import { CarFields, chosen, FIELD, LABEL, NO_CHOICE } from '@/components/app/CarFields'
import { useTr } from '@/i18n/tr'
import { cn } from '@/lib/utils'
import { STATUSES, type Status } from '@/lib/vehicles'

export interface ListedCar { id: string; title: string; line: string; price: string | null; status: Status; cover: string | null; online: boolean; leads: number; photos: number }

export const STATUS_TONE: Record<Status, string> = {
  DRAFT: 'bg-as-cream text-as-muted border-as-line',
  LISTED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  RESERVED: 'bg-amber-50 text-amber-900 border-amber-200',
  SOLD: 'bg-as-ink text-as-cream border-as-ink',
}

export default function VehicleList({ cars }: { cars: ListedCar[] }) {
  const tr = useTr()
  const router = useRouter()
  const [adding, setAdding] = useState(cars.length === 0)
  const [car, setCar] = useState(NO_CHOICE)
  const [price, setPrice] = useState('')
  const [mileage, setMileage] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Status | null>(null)
  const shown = filter ? cars.filter(c => c.status === filter) : cars

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/vehicles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...chosen(car), price, mileage }) })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.id) { router.push(`/app/vehicles/${data.id}`); return }
      setError(tr(data?.error ?? 'Une erreur est survenue. Réessayez.'))
    } catch {
      setError(tr('Connexion au serveur impossible. Réessayez.'))
    }
    setSaving(false)
  }

  return (
    <div className="min-h-screen bg-as-cream pb-24 text-as-ink lg:pb-12">
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] font-bold leading-[1.1]">{tr('Mon parc')}</h1>
            <p className="mt-2 max-w-xl text-[15px] text-as-muted">{tr('Une fiche par voiture, remplie une fois : photos, vidéo, annonce et page pour l’acheteur.')}</p>
          </div>
          {!adding && <button onClick={() => setAdding(true)} className="inline-flex min-h-11 items-center gap-2 rounded-card bg-as-action px-5 text-sm font-semibold hover:bg-as-action-hover"><Plus className="h-4 w-4" />{tr('Ajouter une voiture')}</button>}
        </div>

        {adding && (
          <form onSubmit={add} className="mt-6 max-w-xl rounded-card border border-as-line bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-display text-lg font-semibold">{cars.length ? tr('Ajouter une voiture') : tr('Ajoutez votre première voiture')}</h2>
            <div className="grid grid-cols-2 gap-3">
              <CarFields value={car} onChange={setCar} disabled={saving} />
              <div>
                <label htmlFor="new-price" className={LABEL}>{tr('Prix (€)')}</label>
                <input id="new-price" inputMode="numeric" value={price} maxLength={14} disabled={saving} onChange={e => setPrice(e.target.value)} placeholder="12 990" className={FIELD} />
              </div>
              <div>
                <label htmlFor="new-mileage" className={LABEL}>{tr('Kilométrage')}</label>
                <input id="new-mileage" inputMode="numeric" value={mileage} maxLength={14} disabled={saving} onChange={e => setMileage(e.target.value)} placeholder="42 000" className={FIELD} />
              </div>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-card bg-as-action px-5 text-sm font-semibold hover:bg-as-action-hover disabled:opacity-60">{saving && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Créer la fiche')}</button>
              {cars.length > 0 && <button type="button" onClick={() => setAdding(false)} className="min-h-11 rounded-card px-4 text-sm font-medium text-as-muted hover:text-as-ink">{tr('Annuler')}</button>}
            </div>
          </form>
        )}

        {cars.length > 0 && (
          <div role="group" aria-label={tr('Filtrer par statut')} className="mt-6 flex flex-wrap gap-2">
            {[{ id: null, label: tr('Toutes') }, ...STATUSES.map(s => ({ id: s.id as Status | null, label: tr(s.label) }))].map(f => {
              const count = f.id ? cars.filter(c => c.status === f.id).length : cars.length
              return (
                <button key={f.id ?? 'all'} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', filter === f.id ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line bg-white hover:border-accent-300')}>
                  {f.label} <span className="tabular-nums opacity-70">{count}</span>
                </button>
              )
            })}
          </div>
        )}

        <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(c => (
            <li key={c.id}>
              <Link href={`/app/vehicles/${c.id}`} className="group block overflow-hidden rounded-card border border-as-line bg-white shadow-sm transition-colors hover:border-accent-300">
                <span className="relative flex aspect-[4/3] items-center justify-center bg-as-cream">
                  {!c.cover ? <CarFront className="h-10 w-10 text-as-line" strokeWidth={1.25} />
                    : c.cover.startsWith('data:')
                      // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
                      ? <img src={c.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      : <Image src={c.cover} alt="" fill sizes="(min-width: 1280px) 340px, (min-width: 640px) 45vw, 95vw" className="object-cover" />}
                  <span className={cn('absolute left-3 top-3 rounded-full border px-2.5 py-1 text-xs font-semibold', STATUS_TONE[c.status])}>{tr(STATUSES.find(s => s.id === c.status)!.label)}</span>
                </span>
                <span className="block p-4">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-display text-lg font-semibold">{c.title}</span>
                    {c.price && <span className="shrink-0 font-semibold tabular-nums">{c.price}</span>}
                  </span>
                  <span className="mt-0.5 block text-sm text-as-muted">{c.line || ' '}</span>
                  <span className="mt-2 flex items-center gap-4 text-xs text-as-muted">
                    <span>{tr('{0} visuel{1}', [c.photos, c.photos > 1 ? 's' : ''])}</span>
                    {c.online && <span className="font-medium text-emerald-800">{tr('Page en ligne')}</span>}
                    {c.leads > 0 && <span className="inline-flex items-center gap-1 font-medium text-as-amber"><MessageCircle className="h-3.5 w-3.5" />{c.leads}</span>}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
