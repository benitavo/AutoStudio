'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Camera, Check, Clapperboard, Copy, Download, ExternalLink, Images, Loader2, Mail, PenLine, Phone, Printer, Share2, Star, Trash2, WandSparkles, X } from 'lucide-react'
import { CarFields, chosen, FIELD, LABEL, type CarChoice } from '@/components/app/CarFields'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { trKey } from '@/i18n/tr-core'
import { useTr } from '@/i18n/tr'
import { slugForFile } from '@/lib/bulk-download'
import { announceCredits } from '@/lib/credits-events'
import { downloadRender } from '@/lib/download-file'
import { MAX_PHOTOS } from '@/lib/presentation-video/plan'
import { proposeOrder, viewOf, type ViewKind } from '@/lib/presentation-video/scenario'
import { displayPhone } from '@/lib/phone'
import { newRenderId, requestRender } from '@/lib/render-request'
import { cn } from '@/lib/utils'
import { MAKES, modelsOf, OTHER, yearsOf } from '@/lib/vehicle-catalog'
import { formatMileage, formatPrice, LIMITS, STATUSES, TRUST_POINTS, type Status } from '@/lib/vehicles'
import { ANNOUNCEMENTS, StatusPicture, type Announcement } from './StatusPicture'

export interface SheetPhoto { id: string; thumb: string; url: string; video: boolean; kind: ViewKind; view: string | null; decor: string | null }
interface Car {
  id: string; make: string; model: string; year: string; engine: string; mileage: number | null; price: number | null; previousPrice: number | null
  highlights: string; flaws: string; trustPoints: string[]; status: Status; coverPhotoId: string | null; adText: string; postText: string; slug: string | null; published: boolean
}
interface Lead { id: string; name: string; phone: string | null; email: string | null; message: string | null; at: string }
interface Props {
  siteUrl: string
  car: Car
  dealer: { phone: string; address: string }
  photos: SheetPhoto[]
  library: SheetPhoto[]
  leads: Lead[]
  film: { enabled: boolean; withText: boolean; cost: number }
  /** Null: unlimited. */
  credits: number | null
}

const CARD = 'rounded-2xl border border-as-line bg-white p-5 shadow-sm'
const H2 = 'font-display text-lg font-semibold'
const PRIMARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-as-action px-5 py-2.5 text-sm font-semibold text-as-ink transition-colors hover:bg-as-action-hover disabled:cursor-not-allowed disabled:opacity-60'
const SECOND = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-as-ink px-4 text-sm font-semibold hover:bg-as-cream disabled:cursor-not-allowed disabled:border-as-line disabled:text-as-muted'
const OFFLINE = trKey('Connexion au serveur impossible. Réessayez.')
const FAILED = trKey('Une erreur est survenue. Réessayez.')

function toChoice(car: Pick<Car, 'make' | 'model' | 'year'>): CarChoice {
  const { make, model, year } = car
  if (make && !MAKES.includes(make)) return { make: OTHER, otherMake: make, model: '', otherModel: model, year }
  const listed = modelsOf(make).some(m => m.name === model) && (!year || yearsOf(make, model).includes(Number(year)))
  return { make, otherMake: '', year, ...(listed ? { model, otherModel: '' } : { model: OTHER, otherModel: model }) }
}

function Picture({ url, className }: { url: string; className?: string }) {
  return (
    <span className={cn('relative block overflow-hidden bg-as-cream', className)}>
      {url.startsWith('data:')
        // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
        ? <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        : <Image src={url} alt="" fill sizes="(min-width: 1024px) 220px, 45vw" className="object-cover" />}
    </span>
  )
}

/** A text to paste elsewhere: corrected here, copied in one tap. */
function CopyText({ id, label, value, max, onChange, onSave }: { id: string; label: string; value: string; max: number; onChange: (v: string) => void; onSave: () => void }) {
  const tr = useTr()
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const copy = async () => {
    try { await navigator.clipboard.writeText(value) } catch { field.current?.select(); document.execCommand('copy') }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <button type="button" onClick={() => void copy()} disabled={!value} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-as-amber hover:text-as-ink disabled:opacity-40">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? tr('Copié') : tr('Copier')}</button>
      </div>
      <textarea ref={field} id={id} rows={9} value={value} maxLength={max} onChange={e => onChange(e.target.value)} onBlur={onSave} className={cn(FIELD, 'h-auto py-2.5 leading-relaxed')} />
    </div>
  )
}

export default function VehicleClient({ siteUrl, car: initial, dealer: initialDealer, photos, library, leads, film, credits }: Props) {
  const tr = useTr()
  const router = useRouter()
  const [car, setCar] = useState(initial)
  const [choice, setChoice] = useState(() => toChoice(initial))
  const [price, setPrice] = useState(initial.price === null ? '' : String(initial.price))
  const [mileage, setMileage] = useState(initial.mileage === null ? '' : String(initial.mileage))
  const [dealer, setDealer] = useState(initialDealer)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<{ at: 'sheet' | 'photos' | 'prepare' | 'texts' | 'page'; text: string } | null>(null)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState<null | 'photos' | 'texts' | 'script' | 'video' | 'page'>(null)
  const [missing, setMissing] = useState(false)
  const [showVerify, setShowVerify] = useState(false)
  const [asked, setAsked] = useState<Announcement | null>(null)
  const [copied, setCopied] = useState(false)
  // A video whose answer was lost keeps its name: asked for again, it is found, not paid twice.
  const lostVideo = useRef<string | null>(null)

  const title = [car.make, car.model].filter(Boolean).join(' ')
  const pictures = photos.filter(p => !p.video)
  const films = photos.filter(p => p.video)
  const video = films.at(-1) ?? null
  const cover = pictures.find(p => p.id === car.coverPhotoId) ?? pictures.find(p => p.kind === 'exterior') ?? pictures[0]
  const pageUrl = car.slug ? `${siteUrl}/v/${car.slug}` : null
  const plural = (n: number) => (n === 1 ? '' : 's')

  // One save after the other, so that the last value typed is the one kept. Each resolves to whether
  // it went through: the texts and the video wait for it, since they read the sheet on the server.
  const queue = useRef<Promise<boolean>>(Promise.resolve(true))
  const save = (patch: Record<string, unknown>, at: 'sheet' | 'page' | 'texts' = 'sheet'): Promise<boolean> => {
    const run = async () => {
      setSaveState('saving')
      setError(e => (e?.at === at ? null : e))
      try {
        const res = await fetch(`/api/vehicles/${car.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...patch, locale: tr.locale }) })
        const data = await res.json().catch(() => null)
        if (data?.error === 'email_not_verified') { setShowVerify(true); setSaveState('idle'); return false }
        if (!res.ok) { setError({ at, text: tr(data?.error ?? FAILED) }); setSaveState('idle'); return false }
        setCar(c => ({ ...c, slug: data.slug, published: data.published, price: data.price, previousPrice: data.previousPrice }))
        setSaveState('saved')
        return true
      } catch {
        setError({ at, text: tr(OFFLINE) })
        setSaveState('idle')
        return false
      }
    }
    queue.current = queue.current.then(run)
    return queue.current
  }
  useEffect(() => {
    if (saveState !== 'saved') return
    const t = window.setTimeout(() => setSaveState('idle'), 2500)
    return () => window.clearTimeout(t)
  }, [saveState])

  /** What is saved already, to leave the server alone when a field is only passed through. */
  const saved = useRef<Record<string, unknown>>({ ...initial, price: initial.price === null ? '' : String(initial.price), mileage: initial.mileage === null ? '' : String(initial.mileage), publicPhone: initialDealer.phone, publicAddress: initialDealer.address })
  const saveField = async (key: string, value: unknown, at: 'sheet' | 'page' | 'texts' = 'sheet') => {
    if (saved.current[key] === value) return
    const before = saved.current[key]
    saved.current[key] = value
    if (!(await save({ [key]: value }, at))) saved.current[key] = before
  }
  const changeCar = (next: CarChoice) => {
    setChoice(next)
    const c = chosen(next)
    // Typed names are saved when the field is left, a choice in a list at once.
    if (next.make !== OTHER && next.model !== OTHER) saveIdentity(c)
  }
  const saveIdentity = (c = chosen(choice)) => {
    if (!c.make || !c.model || !c.year) return
    if (c.make === car.make && c.model === car.model && String(c.year) === car.year) return
    setCar(old => ({ ...old, make: c.make, model: c.model, year: String(c.year) }))
    void save(c)
  }
  const toggleTrust = (id: string) => {
    const next = car.trustPoints.includes(id) ? car.trustPoints.filter(t => t !== id) : [...car.trustPoints, id]
    setCar({ ...car, trustPoints: next })
    void save({ trustPoints: next })
  }

  const changePhotos = async (body: Record<string, unknown>) => {
    setBusy('photos')
    setError(null)
    try {
      const res = await fetch(`/api/vehicles/${car.id}/photos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => null)
      if (!res.ok) { setError({ at: 'photos', text: tr(data?.error ?? FAILED) }); return }
      if (typeof body.cover === 'string') setCar(c => ({ ...c, coverPhotoId: body.cover as string }))
      setPicking(false)
      setPicked([])
      router.refresh()
    } catch {
      setError({ at: 'photos', text: tr(OFFLINE) })
    } finally {
      setBusy(null)
    }
  }

  const writeTexts = async (at: 'texts' | 'prepare'): Promise<boolean> => {
    setBusy('texts')
    try {
      const res = await fetch(`/api/vehicles/${car.id}/texts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locale: tr.locale }) })
      const data = await res.json().catch(() => null)
      if (data?.error === 'email_not_verified') { setShowVerify(true); return false }
      if (!res.ok) { setError({ at, text: tr(data?.error ?? FAILED) }); return false }
      Object.assign(saved.current, { adText: data.adText, postText: data.postText })
      setCar(c => ({ ...c, adText: data.adText, postText: data.postText }))
      return true
    } catch {
      setError({ at, text: tr(OFFLINE) })
      return false
    }
  }

  /** The pictures of the video: the decor most seen outside, then the inside, in the order of a road test. */
  const videoLines = () => {
    const count = new Map<string, number>()
    for (const p of pictures) if (p.decor) count.set(p.decor, (count.get(p.decor) ?? 0) + 1)
    const decor = [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
    return proposeOrder(pictures.filter(p => p.kind === 'interior' || p.decor === decor)).slice(0, MAX_PHOTOS)
  }

  const makeVideo = async (): Promise<boolean> => {
    const lines = videoLines()
    const vehicle = {
      make: car.make, model: car.model, year: Number(car.year), engine: car.engine || undefined,
      mileage: car.mileage === null ? undefined : formatMileage(car.mileage, tr), highlights: car.highlights || undefined,
    }
    const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    try {
      let texts: string[] = []
      if (film.withText) {
        setBusy('script')
        const res = await post('/api/presentation-video/text', { vehicle, lines: lines.map(l => ({ photoId: l.id, view: l.view })), locale: tr.locale })
        const data = await res.json().catch(() => null)
        if (data?.error === 'email_not_verified') { setShowVerify(true); return false }
        if (!res.ok || !Array.isArray(data?.lines)) { setError({ at: 'prepare', text: `${tr(data?.error ?? FAILED)} ${tr('Les textes de l’annonce sont prêts. Aucun crédit n’a été consommé.')}` }); return false }
        texts = data.lines
      }
      setBusy('video')
      const renderId = lostVideo.current ?? newRenderId()
      const answer = await requestRender<{ enhancedUrl?: string; error?: string }>(
        () => post('/api/presentation-video', { renderId, vehicleId: car.id, vehicle, format: 'vertical', music: true, voice: film.withText, lines: lines.map((l, i) => ({ photoId: l.id, view: l.view, text: texts[i] ?? '' })) }),
        () => fetch(`/api/photos/${renderId}/status`, { cache: 'no-store' }),
      )
      lostVideo.current = answer.kind === 'lost' ? renderId : null
      if (answer.kind === 'lost') { setError({ at: 'prepare', text: tr('La connexion a été coupée. Si la vidéo a abouti, elle est sur cette fiche : rechargez la page.') }); return false }
      const data = (answer.kind === 'response' ? answer.data : null) as { error?: string; results?: { enhancedUrl?: string; error?: string }[] } | null
      if (data?.error === 'insufficient_credits') { setMissing(true); return false }
      const result = answer.kind === 'recovered' ? answer.result : data?.results?.[0]
      if (!result?.enhancedUrl) { setError({ at: 'prepare', text: tr(result?.error ?? data?.error ?? FAILED) }); return false }
      const me = await fetch('/api/me').then(r => r.json()).catch(() => null)
      if (typeof me?.creditsRemaining === 'number') announceCredits(me.creditsRemaining)
      return true
    } catch {
      setError({ at: 'prepare', text: tr(OFFLINE) })
      return false
    }
  }

  const willFilm = film.enabled && !video
  const prepare = async () => {
    if (busy) return
    setError(null)
    setMissing(false)
    if (!pictures.length) { setError({ at: 'prepare', text: tr('Ajoutez d’abord les photos de la voiture.') }); return }
    if (willFilm && credits !== null && credits < film.cost) { setMissing(true); return }
    setBusy('texts')
    try {
      if (!(await queue.current)) return
      if (!(await writeTexts('prepare'))) return
      if (willFilm && !(await makeVideo())) return
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  const publish = async (on: boolean) => {
    setBusy('page')
    await save({ published: on, publicPhone: dealer.phone, publicAddress: dealer.address }, 'page')
    setBusy(null)
  }
  const share = async () => {
    if (!pageUrl) return
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: `${title} ${car.year}`, url: pageUrl }); return } catch (err) { if ((err as { name?: string }).name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(pageUrl); setCopied(true); window.setTimeout(() => setCopied(false), 2000) } catch { window.prompt(tr('Copier le lien'), pageUrl) }
  }
  const remove = async () => {
    if (!window.confirm(tr('Supprimer cette fiche ? Sa page et les messages reçus seront effacés. Les photos restent dans « Mes rendus », où celles de plus de 30 jours jamais téléchargées sont supprimées.'))) return
    const res = await fetch(`/api/vehicles/${car.id}`, { method: 'DELETE' }).catch(() => null)
    if (res?.ok) router.push('/app/vehicles')
    else setError({ at: 'sheet', text: tr(FAILED) })
  }

  const announcement: Announcement = asked ?? (car.status === 'SOLD' ? 'sold' : car.status === 'RESERVED' ? 'reserved' : car.previousPrice !== null ? 'price' : 'new')
  const announcements = (Object.keys(ANNOUNCEMENTS) as Announcement[]).filter(a => a !== 'price' || car.previousPrice !== null)
  const alert = (at: NonNullable<typeof error>['at']) => error?.at === at && <p role="alert" className="mt-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error.text}</p>
  const steps = [
    { done: pictures.length > 0, label: tr('Photos') },
    { done: !!car.adText, label: tr('Textes') },
    { done: !!video, label: tr('Vidéo') },
    { done: car.published, label: tr('Page en ligne') },
  ]
  const viewName = (p: SheetPhoto) => { const v = viewOf(p.view); return v ? tr(v.label) : p.kind === 'interior' ? tr('Intérieur') : tr('Extérieur') }

  return (
    <div className="min-h-screen bg-as-cream pb-24 text-as-ink lg:pb-12">
      <div className="max-w-[1200px] px-4 py-8 sm:px-6 lg:px-10">
        <Link href="/app/vehicles" className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-as-amber hover:text-as-ink"><ArrowLeft className="h-4 w-4" />{tr('Mon parc')}</Link>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="break-words font-display text-[clamp(1.9rem,4vw,2.6rem)] font-bold leading-[1.1]">{title} <span className="font-medium text-as-muted">{car.year}</span></h1>
            <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 text-[15px] text-as-muted">
              {car.price !== null && <span className="text-xl font-semibold tabular-nums text-as-ink">{formatPrice(car.price, tr)}</span>}
              {car.previousPrice !== null && <span className="inline-flex items-center"><s className="tabular-nums">{formatPrice(car.previousPrice, tr)}</s><button onClick={() => void save({ previousPrice: null })} aria-label={tr('Ne plus afficher l’ancien prix')} title={tr('Ne plus afficher l’ancien prix')} className="flex h-8 w-8 items-center justify-center hover:text-as-ink"><X className="h-3.5 w-3.5" /></button></span>}
              {car.mileage !== null && <span className="tabular-nums">{formatMileage(car.mileage, tr)}</span>}
            </p>
          </div>
          <div>
            <label htmlFor="car-status" className="sr-only">{tr('Statut')}</label>
            <select id="car-status" value={car.status} onChange={e => { const status = e.target.value as Status; setCar({ ...car, status }); setAsked(null); void save({ status }) }} className={cn(FIELD, 'bg-white pr-8 font-semibold')}>
              {STATUSES.map(s => <option key={s.id} value={s.id}>{tr(s.label)}</option>)}
            </select>
          </div>
        </div>

        <section className={cn(CARD, 'mt-6')} aria-labelledby="prepare">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="prepare" className={H2}>{tr('Tout préparer en une fois')}</h2>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                {steps.map(s => <li key={s.label} className={cn('inline-flex items-center gap-1.5', s.done ? 'font-medium' : 'text-as-muted')}><span className={cn('flex h-5 w-5 items-center justify-center rounded-full border', s.done ? 'border-as-action bg-as-action' : 'border-as-line')}>{s.done && <Check className="h-3 w-3" strokeWidth={3} />}</span>{s.label}</li>)}
              </ul>
            </div>
            <div className="max-sm:w-full">
              {pictures.length === 0
                ? <Link href={`/app/editor?vehicle=${car.id}`} className={cn(PRIMARY, 'max-sm:w-full')}><Camera className="h-4 w-4" />{tr('Commencer par les photos')}</Link>
                : (
                  <button onClick={() => void prepare()} disabled={!!busy} className={cn(PRIMARY, 'max-sm:w-full')}>
                    {busy && busy !== 'photos' && busy !== 'page' ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}
                    {busy === 'texts' ? tr('Rédaction de l’annonce…') : busy === 'script' ? tr('Écriture du texte de la vidéo…') : busy === 'video' ? tr('Création de la vidéo…')
                      : willFilm ? tr('Préparer l’annonce et la vidéo · {0} crédit{1}', [film.cost, plural(film.cost)]) : tr('Réécrire l’annonce · gratuit')}
                  </button>
                )}
            </div>
          </div>
          <p className="mt-3 text-sm text-as-muted" aria-live="polite">
            {busy === 'video' || busy === 'script' ? tr('Comptez une à deux minutes. Gardez cette page ouverte.')
              : pictures.length === 0 ? tr('Photographiez la voiture, guidé pas à pas : ses rendus arrivent directement sur cette fiche.')
                : tr('À partir de la fiche et des photos. Remplissez la fiche d’abord : les textes ne disent que ce qu’elle contient.')}
          </p>
          {missing && <p role="alert" className="mt-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{tr('La vidéo demande {0} crédit{1}.', [film.cost, plural(film.cost)])} <Link href="/app/billing?topup=1" className="font-semibold underline underline-offset-2">{tr('Obtenir des crédits →')}</Link></p>}
          {alert('prepare')}
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_400px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <section className={CARD} aria-labelledby="sheet">
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h2 id="sheet" className={H2}>{tr('La fiche')}</h2>
                <span className="text-sm text-as-muted" aria-live="polite">{saveState === 'saving' ? tr('Enregistrement…') : saveState === 'saved' ? tr('Enregistré !') : ''}</span>
              </div>
              <div className="grid grid-cols-2 gap-3" onBlur={e => { if (/^(INPUT)$/.test((e.target as HTMLElement).tagName) && (e.target as HTMLElement).closest('[data-identity]')) saveIdentity() }}>
                <div data-identity className="col-span-2 grid grid-cols-2 gap-3"><CarFields value={choice} onChange={changeCar} /></div>
                <div className="col-span-2">
                  <label htmlFor="car-engine" className={LABEL}>{tr('Motorisation')}</label>
                  <input id="car-engine" value={car.engine} maxLength={LIMITS.engine} onChange={e => setCar({ ...car, engine: e.target.value })} onBlur={() => void saveField('engine', car.engine)} placeholder={tr('1.5 BlueHDi 130')} className={FIELD} />
                </div>
                <div>
                  <label htmlFor="car-price" className={LABEL}>{tr('Prix (€)')}</label>
                  <input id="car-price" inputMode="numeric" value={price} maxLength={14} onChange={e => setPrice(e.target.value)} onBlur={() => void saveField('price', price.trim())} placeholder="12 990" className={FIELD} />
                </div>
                <div>
                  <label htmlFor="car-mileage" className={LABEL}>{tr('Kilométrage')}</label>
                  <input id="car-mileage" inputMode="numeric" value={mileage} maxLength={14} onChange={e => setMileage(e.target.value)} onBlur={() => { const v = mileage.trim(); if (/^[\d\s.,]*$/.test(v)) setCar(c => ({ ...c, mileage: v ? Number(v.replace(/\D/g, '')) : null })); void saveField('mileage', v) }} placeholder="42 000" className={FIELD} />
                </div>
                <fieldset className="col-span-2">
                  <legend className={LABEL}>{tr('Ce qui rassure l’acheteur')}</legend>
                  <div className="flex flex-wrap gap-2">
                    {TRUST_POINTS.map(t => {
                      const on = car.trustPoints.includes(t.id)
                      return <button key={t.id} type="button" aria-pressed={on} onClick={() => toggleTrust(t.id)} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium', on ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>{on && <Check className="h-4 w-4" />}{tr(t.label)}</button>
                    })}
                  </div>
                </fieldset>
                <div className="col-span-2">
                  <label htmlFor="car-highlights" className={LABEL}>{tr('Points forts de cette voiture')}</label>
                  <textarea id="car-highlights" rows={2} value={car.highlights} maxLength={LIMITS.highlights} onChange={e => setCar({ ...car, highlights: e.target.value })} onBlur={() => void saveField('highlights', car.highlights)} placeholder={tr('Première main, toit ouvrant, carnet à jour')} className={cn(FIELD, 'h-auto py-2.5 leading-snug')} />
                </div>
                <div className="col-span-2">
                  <label htmlFor="car-flaws" className={LABEL}>{tr('Défauts connus')}</label>
                  <textarea id="car-flaws" rows={2} value={car.flaws} maxLength={LIMITS.flaws} onChange={e => setCar({ ...car, flaws: e.target.value })} onBlur={() => void saveField('flaws', car.flaws)} aria-describedby="car-flaws-help" placeholder={tr('Rayure sur le pare-chocs arrière, jante avant droite marquée')} className={cn(FIELD, 'h-auto py-2.5 leading-snug')} />
                  <p id="car-flaws-help" className="mt-1.5 text-xs leading-relaxed text-as-muted">{tr('Dits clairement dans l’annonce et sur la page : ils évitent les déplacements inutiles.')}</p>
                </div>
              </div>
              {alert('sheet')}
            </section>

            <section className={CARD} aria-labelledby="photos">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="photos" className={H2}>{tr('Les photos')} <span className="font-normal tabular-nums text-as-muted">{pictures.length}</span></h2>
                <div className="flex flex-wrap gap-2">
                  {library.length > 0 && <button onClick={() => setPicking(!picking)} aria-expanded={picking} className={SECOND}><Images className="h-4 w-4" />{tr('Prendre dans mes rendus')}</button>}
                  <Link href={`/app/editor?vehicle=${car.id}`} className={SECOND}><Camera className="h-4 w-4" />{tr('Nouvelles photos')}</Link>
                </div>
              </div>
              {picking && (
                <div className="mb-5 rounded-xl border border-as-line bg-as-cream p-3">
                  <p className="mb-3 text-sm text-as-muted">{tr('Touchez les rendus de cette voiture, puis ajoutez-les.')}</p>
                  <ul className="grid max-h-[26rem] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
                    {library.map(p => {
                      const on = picked.includes(p.id)
                      return (
                        <li key={p.id}>
                          <button type="button" aria-pressed={on} aria-label={p.video ? tr('Vidéo') : viewName(p)} onClick={() => setPicked(on ? picked.filter(x => x !== p.id) : [...picked, p.id])} className={cn('relative block w-full overflow-hidden rounded-lg border-2', on ? 'border-as-action' : 'border-transparent')}>
                            <Picture url={p.thumb} className="aspect-[4/3]" />
                            {p.video && <Clapperboard className="absolute left-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />}
                            {on && <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-as-action"><Check className="h-4 w-4" /></span>}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <button onClick={() => void changePhotos({ add: picked })} disabled={!picked.length || busy === 'photos'} className={cn(PRIMARY, 'mt-3')}>{busy === 'photos' && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Ajouter à la fiche ({0})', [picked.length])}</button>
                </div>
              )}
              {pictures.length === 0
                ? <p className="rounded-xl border border-dashed border-as-line px-4 py-8 text-center text-sm text-as-muted">{tr('Aucune photo sur cette fiche pour l’instant.')}</p>
                : (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {pictures.map(p => {
                      const main = p.id === cover?.id
                      return (
                        <li key={p.id} className="overflow-hidden rounded-xl border border-as-line">
                          <Picture url={p.thumb} className="aspect-[4/3]" />
                          <span className="flex items-center justify-between gap-1 pl-2.5">
                            <span className="min-w-0 truncate text-xs text-as-muted">{main ? <strong className="font-semibold text-as-ink">{tr('Photo principale')}</strong> : viewName(p)}</span>
                            <span className="flex shrink-0">
                              {!main && <button onClick={() => void changePhotos({ cover: p.id })} disabled={!!busy} aria-label={tr('Mettre en photo principale')} title={tr('Mettre en photo principale')} className="flex h-11 w-9 items-center justify-center text-as-muted hover:text-as-ink"><Star className="h-4 w-4" /></button>}
                              <button onClick={() => void changePhotos({ remove: [p.id] })} disabled={!!busy} aria-label={tr('Retirer de la fiche')} title={tr('Retirer de la fiche')} className="flex h-11 w-9 items-center justify-center text-as-muted hover:text-as-ink"><X className="h-4 w-4" /></button>
                            </span>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              {alert('photos')}
            </section>

            <section className={CARD} aria-labelledby="texts">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                <h2 id="texts" className={H2}>{tr('Les textes à publier')}</h2>
                <button disabled={!!busy} onClick={async () => { setBusy('texts'); setError(null); if (await queue.current) await writeTexts('texts'); setBusy(null) }} className={SECOND}>{busy === 'texts' ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}{car.adText ? tr('Réécrire') : tr('Écrire les textes')}</button>
              </div>
              {car.adText || car.postText ? (
                <div className="grid gap-5 md:grid-cols-2">
                  <CopyText id="car-ad" label={tr('Annonce')} value={car.adText} max={LIMITS.adText} onChange={adText => setCar({ ...car, adText })} onSave={() => void saveField('adText', car.adText, 'texts')} />
                  <CopyText id="car-post" label={tr('Post Instagram et Facebook')} value={car.postText} max={LIMITS.postText} onChange={postText => setCar({ ...car, postText })} onSave={() => void saveField('postText', car.postText, 'texts')} />
                </div>
              ) : <p className="text-sm text-as-muted">{tr('Une annonce et un post, écrits d’après la fiche. Gratuit.')}</p>}
              {car.adText && <p className="mt-3 text-xs text-as-muted">{tr('Relisez avant de publier. Si vous changez la fiche, réécrivez les textes.')}</p>}
              {alert('texts')}
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <section className={CARD} aria-labelledby="page">
              <h2 id="page" className={H2}>{tr('La page pour l’acheteur')}</h2>
              <p className="mb-4 mt-1 text-sm text-as-muted">{tr('Photos, vidéo, prix et contact sur une page à partager, avec un QR code à poser sur le pare-brise.')}</p>
              <div className="space-y-3">
                <div>
                  <label htmlFor="dealer-phone" className={LABEL}>{tr('Téléphone affiché')}</label>
                  <input id="dealer-phone" type="tel" value={dealer.phone} maxLength={LIMITS.publicPhone} onChange={e => setDealer({ ...dealer, phone: e.target.value })} onBlur={() => void saveField('publicPhone', dealer.phone, 'page')} aria-describedby="dealer-phone-help" placeholder="+33 6 12 34 56 78" className={FIELD} />
                  <p id="dealer-phone-help" className="mt-1.5 text-xs leading-relaxed text-as-muted">{tr('Avec l’indicatif du pays (+33, +351…), un bouton WhatsApp s’ajoute.')}</p>
                </div>
                <div>
                  <label htmlFor="dealer-address" className={LABEL}>{tr('Adresse affichée')}</label>
                  <input id="dealer-address" value={dealer.address} maxLength={LIMITS.publicAddress} onChange={e => setDealer({ ...dealer, address: e.target.value })} onBlur={() => void saveField('publicAddress', dealer.address, 'page')} className={FIELD} />
                </div>
              </div>
              {car.published && pageUrl ? (
                <div className="mt-4 border-t border-as-line pt-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800"><span className="h-2 w-2 rounded-full bg-emerald-600" />{tr('Page en ligne')}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={pageUrl} target="_blank" rel="noopener" className={SECOND}><ExternalLink className="h-4 w-4" />{tr('Voir')}</a>
                    <button onClick={() => void share()} className={SECOND}>{copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}{copied ? tr('Lien copié') : tr('Partager')}</button>
                    <Link href={`/app/vehicles/${car.id}/affiche`} className={cn(PRIMARY, 'col-span-2')}><Printer className="h-4 w-4" />{tr('Imprimer l’affiche avec QR code')}</Link>
                  </div>
                  <button onClick={() => void publish(false)} disabled={!!busy} className="mt-2 min-h-11 text-sm font-medium text-as-muted hover:text-as-ink">{tr('Retirer la page')}</button>
                </div>
              ) : <button onClick={() => void publish(true)} disabled={!!busy} className={cn(PRIMARY, 'mt-4 w-full')}>{busy === 'page' && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Mettre la page en ligne')}</button>}
              {alert('page')}
            </section>

            {leads.length > 0 && (
              <section className={CARD} aria-labelledby="leads">
                <h2 id="leads" className={H2}>{tr('Messages reçus')} <span className="font-normal tabular-nums text-as-muted">{leads.length}</span></h2>
                <ul className="mt-2 divide-y divide-as-line">
                  {leads.map(l => (
                    <li key={l.id} className="py-3">
                      <p className="flex items-baseline justify-between gap-3 text-sm"><strong className="min-w-0 break-words font-semibold">{l.name}</strong><time dateTime={l.at} className="shrink-0 text-xs text-as-muted" suppressHydrationWarning>{new Date(l.at).toLocaleDateString(tr.intl, { day: 'numeric', month: 'short' })}</time></p>
                      {l.message && <p className="mt-1 whitespace-pre-line break-words text-sm text-as-muted">{l.message}</p>}
                      <p className="flex flex-wrap gap-x-5">
                        {l.phone && <a href={`tel:${l.phone}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-as-amber hover:text-as-ink"><Phone className="h-4 w-4" />{displayPhone(l.phone)}</a>}
                        {l.email && <a href={`mailto:${l.email}`} className="inline-flex min-h-11 min-w-0 items-center gap-1.5 break-all text-sm font-medium text-as-amber hover:text-as-ink"><Mail className="h-4 w-4 shrink-0" />{l.email}</a>}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className={CARD} aria-labelledby="film">
              <h2 id="film" className={H2}>{tr('La vidéo')}</h2>
              {video ? (
                <>
                  <video key={video.id} src={video.url} poster={video.thumb} controls playsInline preload="none" className="mx-auto mt-4 max-h-[60vh] max-w-full rounded-xl bg-as-ink" />
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button onClick={() => void downloadRender({ id: video.id, url: video.url, filename: `video-${slugForFile(`${title} ${car.year}`)}.mp4` }).catch(() => {})} className={SECOND}><Download className="h-4 w-4" />{tr('Télécharger')}</button>
                    <Link href={`/app/video?correct=${video.id}`} className={SECOND}><PenLine className="h-4 w-4" />{tr('Corriger')}</Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm text-as-muted">{tr('Verticale, avec voix et texte, à partir des photos de cette fiche.')}</p>
                  {pictures.length > 0 && film.enabled && <Link href={`/app/video?vehicle=${car.id}`} className={cn(SECOND, 'mt-3 w-full')}><Clapperboard className="h-4 w-4" />{tr('Composer la vidéo moi-même')}</Link>}
                </>
              )}
            </section>

            {cover && (
              <section className={CARD} aria-labelledby="announce">
                <h2 id="announce" className={H2}>{tr('L’image du moment')}</h2>
                <div role="group" aria-labelledby="announce" className="mb-3 mt-3 flex flex-wrap gap-2">
                  {announcements.map(a => <button key={a} onClick={() => setAsked(a)} aria-pressed={announcement === a} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', announcement === a ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>{tr(ANNOUNCEMENTS[a])}</button>)}
                </div>
                <StatusPicture kind={announcement} source={cover.url} title={`${title} ${car.year}`} price={car.price === null || announcement === 'sold' ? null : formatPrice(car.price, tr)} before={announcement === 'price' && car.previousPrice !== null ? formatPrice(car.previousPrice, tr) : null} filename={`${slugForFile(`${title} ${car.year} ${tr(ANNOUNCEMENTS[announcement])}`)}.jpg`} />
              </section>
            )}

            <button onClick={() => void remove()} className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-as-muted hover:text-rose-700"><Trash2 className="h-4 w-4" />{tr('Supprimer la fiche')}</button>
          </div>
        </div>
      </div>
      {showVerify && <VerifyEmailModal onClose={() => setShowVerify(false)} />}
    </div>
  )
}
