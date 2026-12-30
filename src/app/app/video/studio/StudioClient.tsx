'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Clapperboard, Download, ImageIcon, Loader2, PenLine, X } from 'lucide-react'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { MakeOptions, YearOptions } from '@/components/app/CarFields'
import { trKey } from '@/i18n/tr-core'
import { useTr } from '@/i18n/tr'
import { slugForFile } from '@/lib/bulk-download'
import { announceCredits } from '@/lib/credits-events'
import { downloadRender } from '@/lib/download-file'
import { MAX_CORRECTIONS } from '@/lib/presentation-video/correction'
import { estimate, isTooLong, MAX_DETAILS, MAX_LINE_CHARS, MAX_PHOTOS, MAX_SENTENCE_CHARS, splitSentences, VIDEO_FORMATS } from '@/lib/presentation-video/plan'
import { insertAt, proposeOrder, VIDEO_VIEWS, viewOf } from '@/lib/presentation-video/scenario'
import { DESTINATIONS, HOLDS, MAX_NOTE_CHARS, NO_SETTINGS, SHEET_SECONDS, type Destination, type Point, type ShotMove, type ShotSettings } from '@/lib/presentation-video/signature'
import { newRenderId, requestRender } from '@/lib/render-request'
import { cn } from '@/lib/utils'
import { modelsOf, OTHER } from '@/lib/vehicle-catalog'
import { formatPrice, wholeNumber } from '@/lib/vehicles'
import { CARD, FIELD, ICON_BUTTON, NO_CAR, PRIMARY, Thumb, toForm, type Car, type Correction, type Line, type Props, type SourcePhoto } from '../VideoClient'

// The signature film, one screen per question: the dealer never fills in a technical form. Every
// choice has a sensible answer already, only the pictures and the car are asked for, and what it
// costs is always in sight. The film is drawn by signature.server.ts.

interface StudioLine extends Line { settings: ShotSettings }
type StudioProps = Omit<Props, 'vehicle' | 'correction'> & {
  vehicle?: (NonNullable<Props['vehicle']> & { price: string }) | null
  correction?: (Omit<NonNullable<Props['correction']>, 'lines'> & { lines: StudioLine[]; captions: boolean; showMileage: boolean; sheet: boolean; price: string }) | null
}

const STEPS = [trKey('Photos'), trKey('Voiture'), trKey('Textes'), trKey('Images'), trKey('Son'), trKey('Destination')] as const
const MOVES: { id: ShotMove; label: string; use: string }[] = [
  { id: 'auto', label: trKey('Automatique'), use: trKey('Alterne les mouvements') },
  { id: 'fixe', label: trKey('Fixe'), use: trKey('Rien ne bouge') },
  { id: 'travelling', label: trKey('Travelling'), use: trKey('Glisse le long de la voiture') },
  { id: 'avant', label: trKey('Zoom avant'), use: trKey('S’approche lentement') },
  { id: 'arriere', label: trKey('Zoom arrière'), use: trKey('Recule et découvre la voiture') },
  { id: 'detail', label: trKey('Gros plan'), use: trKey('Va droit au détail choisi') },
]
/** The views a buyer expects; a missing one is said, never required. */
const EXPECTED: { label: string; views: string[] }[] = [
  { label: trKey('avant'), views: ['avant', 'trois-quarts-avant-gauche', 'trois-quarts-avant-droit'] },
  { label: trKey('profil'), views: ['profil-gauche', 'profil-droit'] },
  { label: trKey('arrière'), views: ['arriere', 'trois-quarts-arriere-gauche', 'trois-quarts-arriere-droit'] },
]

interface Choices { destination: Destination; music: boolean; voice: boolean; captions: boolean; showMileage: boolean; showPrice: boolean; sheet: boolean }
const FIRST: Choices = { destination: 'reel', music: true, voice: true, captions: true, showMileage: true, showPrice: true, sheet: true }
const DRAFT_KEY = 'virtuauto-studio-draft'
const HABITS_KEY = 'virtuauto-studio-habits'
interface Draft { userId: string; lines: StudioLine[]; decor: string | null; car: Car; price: string; choices: Choices; step: number }

type Result = { photoId?: string; enhancedUrl?: string; error?: string }

function Switch({ on, onChange, title, children, disabled }: { on: boolean; onChange: (on: boolean) => void; title: string; children?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn('flex min-h-14 cursor-pointer items-center justify-between gap-4 border-b border-as-line py-3 last:border-0', disabled && 'cursor-not-allowed opacity-50')}>
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        {children && <span className="mt-0.5 block text-sm text-as-muted">{children}</span>}
      </span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={e => onChange(e.target.checked)} aria-label={title} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-as-line transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-as-ink peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-as-ink" />
    </label>
  )
}

export default function StudioClient({ userId, photos, initialSelection, costs, enabled, textEnabled, hasLogo, initialCredits, vehicle: stockCar = null, correction: reopened = null }: StudioProps) {
  const tr = useTr()
  const photoOf = (id: string) => photos.find(p => p.id === id)
  const decors = useMemo(() => [...new Set(photos.flatMap(p => (p.decor ? [p.decor] : [])))], [photos])
  const firstDecor = initialSelection.map(id => photoOf(id)?.decor).find(Boolean) ?? decors[0] ?? null

  const [step, setStep] = useState(0)
  const [decor, setDecor] = useState(reopened ? reopened.decor : firstDecor)
  const [lines, setLines] = useState<StudioLine[]>(() => reopened?.lines ?? proposeOrder(initialSelection.flatMap(id => {
    const p = photoOf(id)
    return p && (p.kind === 'interior' || p.decor === firstDecor) ? [{ photoId: p.id, view: p.view, kind: p.kind, text: '', settings: NO_SETTINGS }] : []
  })).slice(0, MAX_PHOTOS))
  const [car, setCar] = useState<Car>(() => (stockCar ? toForm(stockCar) : reopened ? toForm(reopened.car) : NO_CAR))
  const [price, setPrice] = useState(stockCar?.price ?? reopened?.price ?? '')
  const [choices, setChoices] = useState<Choices>(() => (reopened ? {
    destination: DESTINATIONS.find(d => d.format === reopened.format)!.id, music: reopened.music, voice: reopened.voice && reopened.withText, captions: reopened.captions && reopened.withText,
    showMileage: reopened.showMileage, showPrice: !!reopened.price, sheet: reopened.sheet,
  } : { ...FIRST, voice: textEnabled, captions: textEnabled }))
  const [habits, setHabits] = useState<Choices | null>(null)
  const [useHabits, setUseHabits] = useState(false)
  const [current, setCurrent] = useState(0)

  const [writing, setWriting] = useState(false)
  const [textError, setTextError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credits, setCredits] = useState(initialCredits)
  const [short, setShort] = useState<{ available: number; required: number } | null>(null)
  const [video, setVideo] = useState<{ id: string; url: string } | null>(null)
  const [correction, setCorrection] = useState<Correction | null>(reopened?.state ?? null)
  const [showVerify, setShowVerify] = useState(false)
  const resultRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const stepsRef = useRef<HTMLElement>(null)
  // A video whose answer was lost keeps its name: asked for again, it is found, not paid twice.
  const lost = useRef<{ id: string; settings: string } | null>(null)

  // On a phone the six steps do not fit side by side: the current one stays in sight.
  useEffect(() => {
    const nav = stepsRef.current
    const on = nav?.querySelector<HTMLElement>('[aria-current="step"]')
    if (nav && on) nav.scrollTo({ left: nav.scrollLeft + on.getBoundingClientRect().left - nav.getBoundingClientRect().left - 60 })
  }, [step])

  const draftKey = stockCar ? `${DRAFT_KEY}-${stockCar.id}` : DRAFT_KEY
  const [draftRead, setDraftRead] = useState(false)
  useEffect(() => {
    if (reopened) return
    try {
      const kept = JSON.parse(localStorage.getItem(HABITS_KEY) ?? 'null') as { userId: string; choices: Choices } | null
      if (kept?.userId === userId) setHabits({ ...FIRST, ...kept.choices })
      const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as Draft | null
      if (draft?.userId === userId && !initialSelection.length) {
        setDecor(draft.decor)
        setLines(draft.lines.filter(l => photoOf(l.photoId)))
      }
      if (draft?.userId === userId) {
        if (initialSelection.length) setLines(prev => prev.map(l => draft.lines.find(d => d.photoId === l.photoId) ?? l))
        if (!stockCar) { setCar({ ...NO_CAR, ...draft.car }); setPrice(draft.price) }
        setChoices({ ...FIRST, ...draft.choices })
        // Back from buying credits: the same screen.
        if (draft.lines.length) setStep(Math.min(STEPS.length - 1, draft.step))
      }
    } catch { /* unreadable: a blank form */ }
    setDraftRead(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  useEffect(() => {
    if (!draftRead) return
    try { sessionStorage.setItem(draftKey, JSON.stringify({ userId, lines, decor, car, price, choices, step } satisfies Draft)) } catch { /* private mode: nothing kept */ }
  }, [draftRead, draftKey, userId, lines, decor, car, price, choices, step])

  const models = useMemo(() => modelsOf(car.make), [car.make])
  const vehicle = {
    make: (car.make === OTHER ? car.otherMake : car.make).trim(),
    model: (car.make === OTHER || car.model === OTHER ? car.otherModel : car.model).trim(),
    year: Number(car.year),
    engine: car.engine.trim() || undefined,
    mileage: car.mileage.trim() || undefined,
    highlights: car.highlights.trim() || undefined,
  }
  const hasVehicle = !!(vehicle.make && vehicle.model && vehicle.year)
  const amount = wholeNumber(price)
  const withText = textEnabled && (choices.captions || choices.voice) && lines.some(l => l.text.trim())
  const sentences = lines.map(l => (withText ? splitSentences(l.text) : []))
  const closing = choices.sheet && (hasVehicle || hasLogo)
  const holds = lines.map(l => l.settings.hold)
  const fit = estimate(sentences, closing ? SHEET_SECONDS : 0, holds)
  const tooLong = isTooLong(sentences, closing ? SHEET_SECONDS : 0, holds)
  const tooWide = sentences.flat().some(s => s.length > MAX_SENTENCE_CHARS)
  const free = !!correction && correction.left > 0 && lines.length > 0 && lines.every(l => correction.photoIds.includes(l.photoId))
  const cost = free ? (withText && !correction.textPaid ? costs.text : 0) : costs.video + (withText ? costs.text : 0)
  const plural = (n: number) => (n === 1 ? '' : 's')
  const destination = DESTINATIONS.find(d => d.id === choices.destination) ?? DESTINATIONS[0]
  const format = destination.format
  const choose = (patch: Partial<Choices>) => setChoices(prev => ({ ...prev, ...patch }))

  const viewName = (line: Pick<Line, 'view' | 'kind'>) => {
    const view = viewOf(line.view)
    return view && view.kind === line.kind ? tr(view.label) : line.kind === 'interior' ? tr('Intérieur') : tr('Extérieur')
  }
  const toggle = (p: SourcePhoto) => setLines(prev => {
    if (prev.some(l => l.photoId === p.id)) return prev.filter(l => l.photoId !== p.id)
    if (prev.length >= MAX_PHOTOS) return prev
    const line: StudioLine = { photoId: p.id, view: p.view, kind: p.kind, text: '', settings: NO_SETTINGS }
    const at = insertAt(prev, line)
    return [...prev.slice(0, at), line, ...prev.slice(at)]
  })
  const move = (i: number, by: -1 | 1) => { setLines(prev => { const next = [...prev]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next }); setCurrent(i + by) }
  const change = (i: number, patch: Partial<StudioLine>) => setLines(prev => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const set = (i: number, patch: Partial<ShotSettings>) => setLines(prev => prev.map((l, j) => (j === i ? { ...l, settings: { ...l.settings, ...patch } } : l)))
  const missing = EXPECTED.filter(e => !lines.some(l => e.views.includes(l.view ?? ''))).map(e => tr(e.label)).concat(lines.some(l => l.kind === 'interior') ? [] : [tr('intérieur')])

  // What keeps the film from being made, and the screen where it is put right.
  const blockers: { step: number; text: string }[] = [
    ...(lines.length ? [] : [{ step: 0, text: tr('Choisissez au moins une photo de la voiture.') }]),
    ...(hasVehicle ? [] : [{ step: 1, text: tr('Choisissez la marque, le modèle et l’année.') }]),
    ...(amount === undefined ? [{ step: 1, text: tr('Le prix n’est pas valide.') }] : []),
    ...(tooWide ? [{ step: 2, text: tr('Une phrase est trop longue pour l’écran d’un téléphone. Raccourcissez-la.') }] : []),
    ...(tooLong ? [{ step: 2, text: tr('Ce texte dure plus de 35 secondes. Raccourcissez-le.') }] : []),
  ]
  const here = blockers.find(b => b.step === step)
  const go = (to: number) => { setStep(to); setError(null); topRef.current?.scrollIntoView({ block: 'start' }) }

  const writeText = async (only?: number) => {
    setWriting(true)
    setTextError(null)
    try {
      const res = await fetch('/api/presentation-video/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicle, lines: lines.map(l => ({ photoId: l.photoId, view: l.view })), locale: tr.locale }),
      })
      const data = await res.json().catch(() => null) as { error?: string; lines?: unknown } | null
      if (data?.error === 'email_not_verified') setShowVerify(true)
      else if (!res.ok || !Array.isArray(data?.lines)) setTextError(tr(data?.error ?? 'Le texte n’a pas pu être généré. Réessayez, ou écrivez le vôtre.'))
      else {
        const written = data.lines as unknown[]
        setLines(prev => prev.map((l, i) => (only !== undefined && only !== i ? l : { ...l, text: typeof written[i] === 'string' ? written[i] as string : '' })))
      }
    } catch {
      setTextError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setWriting(false)
    }
  }

  const create = async () => {
    if (creating || blockers.length) return
    setError(null)
    setShort(null)
    if (credits !== null && credits < cost) { setShort({ available: credits, required: cost }); return }
    setCreating(true)
    const request = {
      template: 'signature',
      lines: lines.map(l => ({ photoId: l.photoId, view: l.view, text: withText ? l.text.trim() : '', settings: l.settings })),
      format, music: choices.music, voice: withText && choices.voice, captions: choices.captions,
      vehicle, vehicleId: stockCar?.id, locale: tr.locale,
      price: choices.showPrice ? amount ?? null : null, showMileage: choices.showMileage, sheet: choices.sheet,
      correctionOf: free ? correction.videoId : undefined,
    }
    const settings = JSON.stringify(request)
    const renderId = lost.current?.settings === settings ? lost.current.id : newRenderId()
    try {
      const answer = await requestRender<Result>(
        () => fetch('/api/presentation-video', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request, renderId }) }),
        () => fetch(`/api/photos/${renderId}/status`, { cache: 'no-store' }),
      )
      lost.current = answer.kind === 'lost' ? { id: renderId, settings } : null
      if (answer.kind === 'lost') { setError(tr('La connexion a été coupée. Si votre vidéo a abouti, elle est dans « Mes rendus » ; sinon, relancez : elle ne sera pas payée deux fois.')); return }
      const data = (answer.kind === 'response' ? answer.data : null) as { error?: string; available?: number; required?: number; results?: Result[]; correctionsLeft?: number } | null
      if (data?.error === 'insufficient_credits') { setShort({ available: data.available ?? 0, required: data.required ?? cost }); return }
      if (data?.error === 'email_not_verified') { setShowVerify(true); return }
      const result = answer.kind === 'recovered' ? answer.result : data?.results?.[0]
      if (!result?.enhancedUrl || !result.photoId) { setError(tr(result?.error ?? data?.error ?? 'La vidéo n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.')); return }
      setVideo({ id: result.photoId, url: result.enhancedUrl })
      setCorrection({
        videoId: result.photoId, photoIds: free ? correction.photoIds : lines.map(l => l.photoId),
        textPaid: withText || (free && correction.textPaid), left: data?.correctionsLeft ?? (free ? correction.left - 1 : MAX_CORRECTIONS),
      })
      try { localStorage.setItem(HABITS_KEY, JSON.stringify({ userId, choices })) } catch { /* private mode */ }
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
      if (credits !== null) {
        const me = await fetch('/api/me').then(r => r.json()).catch(() => null)
        if (typeof me?.creditsRemaining === 'number') { setCredits(me.creditsRemaining); announceCredits(me.creditsRemaining) }
      }
    } finally {
      setCreating(false)
    }
  }

  const download = () => {
    if (!video) return
    void downloadRender({ id: video.id, url: video.url, filename: `virtuauto-video-${slugForFile(`${vehicle.make} ${vehicle.model} ${vehicle.year}`)}.mp4` }).catch(() => setError(tr('Le téléchargement a échoué. Réessayez.')))
  }

  const editorHref = stockCar ? `/app/editor?vehicle=${stockCar.id}` : '/app/editor'
  if (photos.length === 0 || !enabled) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-24 text-center">
        <Clapperboard className="mb-5 h-8 w-8 text-as-amber" strokeWidth={1.5} />
        <h1 className="mb-2 font-display text-xl font-bold text-as-ink">{tr('Nouvelle vidéo')}</h1>
        <p className="mb-6 text-sm text-as-muted">{enabled ? tr('La vidéo se fait à partir de vos rendus. Commencez par photographier la voiture sous plusieurs angles et choisir son fond.') : tr('La création de vidéos est momentanément indisponible.')}</p>
        {enabled && <Link href={editorHref} className={PRIMARY}>{tr('Créer mes rendus')}</Link>}
      </div>
    )
  }

  const shown = lines[Math.min(current, Math.max(0, lines.length - 1))]
  const index = shown ? lines.indexOf(shown) : 0
  const shownPhoto = shown && photoOf(shown.photoId)
  const tile = (p: SourcePhoto) => {
    const position = lines.findIndex(l => l.photoId === p.id) + 1
    const name = viewName(p)
    const full = !position && lines.length >= MAX_PHOTOS
    return (
      <li key={p.id}>
        <button type="button" onClick={() => toggle(p)} disabled={full} aria-pressed={!!position} aria-label={name} className={cn('relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-as-cream', position ? 'border-as-action' : 'border-transparent hover:border-as-line', full && 'opacity-40')}>
          <Thumb url={p.url} className="absolute inset-0" />
          <span className="absolute bottom-1.5 left-1.5 rounded bg-as-ink/80 px-1.5 py-0.5 text-[11px] font-medium text-as-cream">{name}</span>
          <span className={cn('absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums', position ? 'border-as-action bg-as-action text-as-ink' : 'border-white bg-as-ink/30')}>{position || ''}</span>
        </button>
      </li>
    )
  }

  /** The pictures of the film in their order, to choose the one being worked on. */
  const strip = (
    <ol className="flex gap-2 overflow-x-auto pb-2">
      {lines.map((l, i) => (
        <li key={l.photoId} className="shrink-0">
          <button type="button" onClick={() => setCurrent(i)} aria-pressed={i === index} aria-label={tr('Image {0} : {1}', [i + 1, viewName(l)])} className={cn('relative block h-16 w-[5.4rem] overflow-hidden rounded-lg border-2', i === index ? 'border-as-action' : 'border-transparent')}>
            <Thumb url={photoOf(l.photoId)!.url} className="absolute inset-0" />
            <span className="absolute left-1 top-1 rounded bg-as-ink/80 px-1.5 text-[11px] font-semibold tabular-nums text-as-cream">{i + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  )

  const pointAt = (e: MouseEvent<HTMLButtonElement>) => {
    // A click made with the keyboard has no place: the arrows move the point instead.
    if (e.detail === 0) { if (!shown.settings.point) set(index, { point: { x: 0.5, y: 0.5 } }); return }
    const box = e.currentTarget.getBoundingClientRect()
    set(index, { point: { x: Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)) } })
  }
  const nudge = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
    if (!by) return
    e.preventDefault()
    const from: Point = shown.settings.point ?? { x: 0.5, y: 0.5 }
    set(index, { point: { x: Math.min(1, Math.max(0, from.x + by[0] * 0.02)), y: Math.min(1, Math.max(0, from.y + by[1] * 0.02)) } })
  }

  const screens: ReactNode[] = [
    // 1. Photos
    <div key="photos">
      <h2 className="font-display text-2xl font-bold">{tr('Quelles photos dans la vidéo ?')}</h2>
      <p className="mt-1 text-[15px] text-as-muted">{tr('Jusqu’à 10 images de la même voiture, dans un seul décor. Elles se rangent toutes seules.')}</p>
      {habits && (
        <div className="mt-4 rounded-xl bg-as-cream px-4">
          <Switch on={useHabits} onChange={on => { setUseHabits(on); if (on) setChoices(habits) }} title={tr('Reprendre mes réglages habituels')}>{tr('Destination, voix, musique et fiche de votre dernière vidéo.')}</Switch>
        </div>
      )}
      {decors.length > 1 && (
        <div role="group" aria-label={tr('Décor de l’extérieur')} className="mt-4 flex flex-wrap gap-2">
          {decors.map(name => (
            <button key={name} type="button" aria-pressed={decor === name} onClick={() => { if (name !== decor) { setDecor(name); setLines(prev => prev.filter(l => l.kind === 'interior')) } }} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', decor === name ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>{tr(name)}</button>
          ))}
        </div>
      )}
      <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">{photos.filter(p => p.kind === 'interior' || p.decor === decor).map(tile)}</ul>
      {lines.length > 0 && missing.length > 0 && <p role="status" className="mt-4 text-sm text-as-muted">{tr('Il manque une vue : {0}. La vidéo se fait quand même.', [missing.join(', ')])}</p>}
      <Link href={editorHref} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-amber hover:text-as-ink"><ImageIcon className="h-4 w-4" />{tr('Ajouter des photos ou changer le fond')}</Link>
    </div>,

    // 2. The car
    <div key="car">
      <h2 className="font-display text-2xl font-bold">{tr('Quelle est cette voiture ?')}</h2>
      <p className="mt-1 text-[15px] text-as-muted">{tr('Un champ laissé vide n’apparaît pas dans la vidéo. Rien n’est inventé.')}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm font-medium">{tr('Marque')}
          <select value={car.make} onChange={e => setCar({ ...car, make: e.target.value, model: '', otherModel: '', year: '' })} className={cn(FIELD, 'mt-1.5')}><MakeOptions /></select>
          {car.make === OTHER && <input value={car.otherMake} maxLength={40} onChange={e => setCar({ ...car, otherMake: e.target.value })} aria-label={tr('Autre marque')} placeholder={tr('Autre marque')} className={cn(FIELD, 'mt-2')} />}
        </label>
        <label className="text-sm font-medium">{tr('Modèle')}
          {car.make !== OTHER && (
            <select value={car.model} disabled={!car.make} onChange={e => setCar({ ...car, model: e.target.value, otherModel: '', year: '' })} className={cn(FIELD, 'mt-1.5')}>
              <option value="">{tr('Choisir')}</option>
              {models.map(m => <option key={m.name}>{m.name}</option>)}
              <option value={OTHER}>{tr('Autre modèle')}</option>
            </select>
          )}
          {(car.make === OTHER || car.model === OTHER) && <input value={car.otherModel} maxLength={40} onChange={e => setCar({ ...car, otherModel: e.target.value })} aria-label={tr('Autre modèle')} placeholder={tr('Autre modèle')} className={cn(FIELD, 'mt-2')} />}
        </label>
        <label className="text-sm font-medium">{tr('Année')}
          <select value={car.year} disabled={!car.model && car.make !== OTHER} onChange={e => setCar({ ...car, year: e.target.value })} className={cn(FIELD, 'mt-1.5')}><YearOptions make={car.make} model={car.model} /></select>
        </label>
        <label className="col-span-2 text-sm font-medium">{tr('Motorisation')}<input value={car.engine} maxLength={MAX_DETAILS.engine} onChange={e => setCar({ ...car, engine: e.target.value })} placeholder={tr('1.5 BlueHDi 130')} className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="text-sm font-medium">{tr('Kilométrage')}<input value={car.mileage} maxLength={MAX_DETAILS.mileage} onChange={e => setCar({ ...car, mileage: e.target.value })} placeholder={tr('42 000 km')} className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="text-sm font-medium">{tr('Prix')}<input value={price} inputMode="numeric" maxLength={12} onChange={e => setPrice(e.target.value)} placeholder="12 990 €" className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="col-span-2 text-sm font-medium">{tr('Points forts de cette voiture')}<textarea rows={2} value={car.highlights} maxLength={MAX_DETAILS.highlights} onChange={e => setCar({ ...car, highlights: e.target.value })} placeholder={tr('Première main, toit ouvrant, carnet à jour')} className={cn(FIELD, 'mt-1.5 h-auto py-2.5 leading-snug')} /></label>
      </div>
    </div>,

    // 3. Words
    <div key="words">
      <h2 className="font-display text-2xl font-bold">{tr('Que dit la vidéo ?')}</h2>
      <p className="mt-1 text-[15px] text-as-muted">{tr('Une phrase courte par image, écrite d’après la voiture. Corrigez ce que vous voulez.')}</p>
      {textEnabled ? (
        <>
          <button type="button" onClick={() => void writeText()} disabled={!hasVehicle || !lines.length || writing} className={cn(PRIMARY, 'mt-4')}>
            {writing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
            {writing ? tr('Rédaction en cours…') : lines.some(l => l.text.trim()) ? tr('Proposer un autre texte') : tr('Générer le texte')}
          </button>
          {textError && <p role="alert" className="mt-2 text-sm text-rose-700">{textError}</p>}
          <ol className="mt-4 space-y-3">
            {lines.map((l, i) => {
              const long = splitSentences(l.text).some(s => s.length > MAX_SENTENCE_CHARS)
              return (
                <li key={l.photoId} className="flex gap-3">
                  <Thumb url={photoOf(l.photoId)!.url} className="h-[4.5rem] w-24 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <textarea rows={2} value={l.text} maxLength={MAX_LINE_CHARS} onFocus={() => setCurrent(i)} onChange={e => change(i, { text: e.target.value })} aria-label={tr('Phrase de l’image {0}', [i + 1])} aria-invalid={long} placeholder={tr('La phrase dite sur cette image.')} className={cn(FIELD, 'h-auto py-2 leading-snug', long && 'border-rose-400')} />
                    {long && <p className="mt-1 text-xs font-semibold text-rose-700">{tr('Phrase trop longue : {0} caractères au plus.', [MAX_SENTENCE_CHARS])}</p>}
                    {l.text.trim() && <button type="button" disabled={writing || !hasVehicle} onClick={() => void writeText(i)} className="mt-1 min-h-8 text-xs font-medium text-as-amber hover:text-as-ink disabled:opacity-50">{tr('Proposer une autre phrase')}</button>}
                  </div>
                </li>
              )
            })}
          </ol>
          <div className="mt-4 border-t border-as-line">
            <Switch on={choices.captions} onChange={captions => choose({ captions })} title={tr('Sous-titres')}>{tr('La phrase s’affiche à côté de la voiture, jamais dessus.')}</Switch>
          </div>
        </>
      ) : <p className="mt-4 text-sm text-as-muted">{tr('La création de textes est momentanément indisponible.')}</p>}
      <Switch on={choices.sheet} onChange={sheet => choose({ sheet })} title={tr('Fiche de la voiture à la fin')}>{tr('Ses caractéristiques, votre logo et votre téléphone.')}</Switch>
      <Switch on={choices.showPrice} disabled={!choices.sheet || !amount} onChange={showPrice => choose({ showPrice })} title={tr('Afficher le prix')}>{amount ? formatPrice(amount, tr) : tr('Aucun prix saisi')}</Switch>
      <Switch on={choices.showMileage} disabled={!choices.sheet || !vehicle.mileage} onChange={showMileage => choose({ showMileage })} title={tr('Afficher le kilométrage')}>{vehicle.mileage ?? tr('Aucun kilométrage saisi')}</Switch>
    </div>,

    // 4. Pictures
    <div key="pictures">
      <h2 className="font-display text-2xl font-bold">{tr('Comment bouge chaque image ?')}</h2>
      <p className="mb-4 mt-1 text-[15px] text-as-muted">{tr('Tout est déjà réglé. Changez une image si vous le souhaitez.')}</p>
      {strip}
      {shown && shownPhoto && (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <select value={VIDEO_VIEWS.some(v => v.id === shown.view && v.kind === shown.kind) ? shown.view! : ''} onChange={e => change(index, { view: e.target.value || null })} aria-label={tr('Vue de l’image {0}', [index + 1])} className={cn(FIELD, 'max-w-[15rem]')}>
              <option value="">{tr('Choisir la vue')}</option>
              {VIDEO_VIEWS.filter(v => v.kind === shown.kind).map(v => <option key={v.id} value={v.id}>{tr(v.label)}</option>)}
            </select>
            <span className="flex gap-1.5">
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={tr('Monter l’image {0}', [index + 1])} className={ICON_BUTTON}><ChevronUp className="h-5 w-5 -rotate-90" /></button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === lines.length - 1} aria-label={tr('Descendre l’image {0}', [index + 1])} className={ICON_BUTTON}><ChevronDown className="h-5 w-5 -rotate-90" /></button>
              <button type="button" onClick={() => setLines(prev => prev.filter((_, j) => j !== index))} aria-label={tr('Retirer l’image {0}', [index + 1])} className={ICON_BUTTON}><X className="h-5 w-5" /></button>
            </span>
          </div>
          <div role="radiogroup" aria-label={tr('Mouvement de la caméra')} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {MOVES.map(m => (
              <label key={m.id} className={cn('cursor-pointer rounded-xl border px-3 py-2.5 focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', shown.settings.move === m.id ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')}>
                <input type="radio" name={`move-${shown.photoId}`} checked={shown.settings.move === m.id} onChange={() => set(index, { move: m.id })} className="sr-only" />
                <span className="block text-sm font-semibold">{tr(m.label)}</span>
                <span className="block text-xs leading-tight text-as-muted">{tr(m.use)}</span>
              </label>
            ))}
          </div>
          <p className="mt-5 text-sm font-semibold">{tr('Montrer un détail')}</p>
          <p className="mb-2 text-sm text-as-muted">{tr('Touchez la photo à l’endroit du détail : la vidéo l’annote, puis s’en approche.')}</p>
          <button type="button" onClick={pointAt} onKeyDown={nudge} aria-label={tr('Placer le détail sur la photo')} className="relative block w-full cursor-crosshair overflow-hidden rounded-xl bg-as-ink">
            {/* eslint-disable-next-line @next/next/no-img-element -- its own proportions, whole: the point is a fraction of it */}
            <img src={shownPhoto.url} alt="" className="block w-full" />
            {shown.settings.point && <span aria-hidden className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-as-cream bg-as-ink/40 after:absolute after:inset-[6px] after:rounded-full after:bg-as-sand" style={{ left: `${shown.settings.point.x * 100}%`, top: `${shown.settings.point.y * 100}%` }} />}
          </button>
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_auto]">
            <label className="text-sm font-medium">{tr('Annotation')}<input value={shown.settings.note} maxLength={MAX_NOTE_CHARS} disabled={!shown.settings.point} onChange={e => set(index, { note: e.target.value })} placeholder={shown.settings.point ? tr('Jantes 19 pouces') : tr('Placez d’abord le détail')} className={cn(FIELD, 'mt-1.5')} /></label>
            <label className="text-sm font-medium">{tr('Durée')}
              <select value={shown.settings.hold ?? ''} onChange={e => set(index, { hold: e.target.value ? Number(e.target.value) : null })} className={cn(FIELD, 'mt-1.5')}>
                <option value="">{tr('Automatique')}</option>
                {HOLDS.map(h => <option key={h} value={h}>{tr('{0} s au moins', [h])}</option>)}
              </select>
            </label>
          </div>
          {shown.settings.point && <button type="button" onClick={() => set(index, { point: null, note: '' })} className="mt-1 min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Retirer le détail')}</button>}
        </div>
      )}
    </div>,

    // 5. Sound
    <div key="sound">
      <h2 className="font-display text-2xl font-bold">{tr('Avec quel son ?')}</h2>
      <div className="mt-3">
        <Switch on={choices.voice} disabled={!textEnabled} onChange={voice => choose({ voice })} title={tr('Voix')}>{tr('Une voix de reportage dit chaque phrase au-dessus de la musique, dans la langue où elle est écrite.')}</Switch>
        <Switch on={choices.music} onChange={music => choose({ music })} title={tr('Musique')}>{tr('Libre de droits, elle baisse d’elle-même sous la voix.')}</Switch>
      </div>
    </div>,

    // 6. Destination
    <div key="destination">
      <h2 className="font-display text-2xl font-bold">{tr('Où va cette vidéo ?')}</h2>
      <p className="mt-1 text-[15px] text-as-muted">{tr('Le format et la place des textes suivent votre choix.')}</p>
      <div role="radiogroup" aria-label={tr('Destination')} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {DESTINATIONS.map(d => {
          const { width, height } = VIDEO_FORMATS[d.format]
          return (
            <label key={d.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', choices.destination === d.id ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')}>
              <input type="radio" name="destination" checked={choices.destination === d.id} onChange={() => choose({ destination: d.id })} className="sr-only" />
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center"><span className={cn('rounded-[3px] border-2', choices.destination === d.id ? 'border-as-ink bg-as-action' : 'border-as-muted')} style={{ height: height >= width ? 32 : 18, width: height > width ? 18 : 32 }} /></span>
              <span className="text-sm font-semibold leading-tight">{tr(d.label)}</span>
            </label>
          )
        })}
      </div>
      <dl className="mt-5 divide-y divide-as-line border-y border-as-line text-sm">
        {([
          [tr('Images'), String(lines.length)],
          [tr('Décor'), decor ? tr(decor) : '–'],
          [tr('Textes'), !withText ? tr('Sans') : choices.captions ? tr('Sous-titres') : tr('Dits par la voix')],
          [tr('Voix'), withText && choices.voice ? tr('Oui') : tr('Sans')],
          [tr('Musique'), choices.music ? tr('Oui') : tr('Sans')],
          [tr('Durée'), tr('environ {0} secondes', [Math.round(fit.seconds)])],
          [tr('Coût maximum'), cost ? tr('{0} crédit{1}', [cost, plural(cost)]) : tr('Gratuit')],
        ] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-as-muted">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <p className="mt-2 text-xs text-as-muted">{tr('En cas d’échec, vos crédits vous sont rendus automatiquement.')}</p>
      {blockers.length > 0 && (
        <ul className="mt-4 space-y-1">
          {blockers.map(b => <li key={b.text}><button type="button" onClick={() => go(b.step)} className="min-h-11 text-left text-sm font-semibold text-rose-700 underline underline-offset-2">{b.text}</button></li>)}
        </ul>
      )}
    </div>,
  ]

  const frame = VIDEO_FORMATS[format]
  const said = shown ? splitSentences(shown.text)[0] : ''
  return (
    <div className="min-h-screen bg-as-cream pb-28 text-as-ink lg:pb-12">
      <div ref={topRef} className="max-w-[1200px] scroll-mt-4 px-4 py-6 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="font-display text-[clamp(1.7rem,4vw,2.4rem)] font-bold leading-[1.1]">{stockCar ? tr('Vidéo de la {0}', [stockCar.title]) : tr('Nouvelle vidéo')}</h1>
          <Link href="/app/video" className="min-h-11 content-center text-sm font-medium text-as-amber hover:text-as-ink">{tr('Revenir au montage simple')}</Link>
        </div>

        <nav ref={stepsRef} aria-label={tr('Étapes de la vidéo')} className="mt-3 overflow-x-auto">
          <ol className="flex min-w-max gap-1.5">
            {STEPS.map((name, i) => {
              const done = i < step && !blockers.some(b => b.step === i)
              return (
                <li key={name}>
                  <button type="button" onClick={() => go(i)} disabled={creating} aria-current={i === step ? 'step' : undefined} className={cn('inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold', i === step ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line bg-white hover:border-accent-300')}>
                    {done ? <Check className="h-4 w-4" /> : <span className="tabular-nums">{i + 1}</span>}{tr(name)}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        {video && (
          <section ref={resultRef} aria-label={tr('Votre vidéo')} className={cn(CARD, 'mt-5 scroll-mt-4')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">{tr('Votre vidéo est prête')}</h2>
              <button onClick={download} className={PRIMARY}><Download className="h-4 w-4" />{tr('Télécharger la vidéo')}</button>
            </div>
            <video key={video.id} src={video.url} controls autoPlay muted loop playsInline className="mx-auto mt-4 max-h-[70vh] max-w-full rounded-img bg-as-ink" />
            {correction && correction.left > 0 && <p className="mt-3 text-center text-sm font-medium">{tr('Un mot, un mouvement ou le format à changer ? Revenez à l’étape voulue et refaites-la gratuitement : {0} correction{1} possible{1}.', [correction.left, plural(correction.left)])}</p>}
          </section>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_300px] lg:items-start">
          <section className={cn(CARD, 'min-w-0')}>
            <fieldset disabled={creating} className="min-w-0">{screens[step]}</fieldset>
          </section>

          <aside aria-label={tr('Aperçu')} className="lg:sticky lg:top-6">
            <div className="relative mx-auto max-h-[62vh] overflow-hidden rounded-2xl bg-as-ink max-lg:max-w-[240px]" style={{ aspectRatio: `${frame.width} / ${frame.height}` }}>
              {shownPhoto && (
                // eslint-disable-next-line @next/next/no-img-element -- a sketch of the frame, its own proportions kept
                <img src={shownPhoto.url} alt="" className={cn('absolute', format === 'landscape' ? 'right-0 top-0 h-full w-[72%] object-cover [mask-image:linear-gradient(to_right,transparent,black_35%)]' : 'left-0 w-full [mask-image:linear-gradient(to_bottom,transparent,black_25%,black_72%,transparent)]', format === 'vertical' && 'top-[14%] scale-[1.12]', format === 'square' && 'top-0')} />
              )}
              <div className={cn('absolute text-as-cream', format === 'vertical' ? 'left-[6%] right-[15%] top-[59%]' : format === 'square' ? 'inset-x-[5%] top-[71%]' : 'left-[5%] top-[37%] w-[30%]')}>
                {index === 0 && hasVehicle && <p className="font-display text-2xl font-extrabold uppercase leading-none">{vehicle.model}</p>}
                {choices.captions && said && <p className="mt-1.5 font-display text-sm font-bold leading-tight">{said}</p>}
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-as-muted">{tr('Aperçu de la mise en page')}</p>
          </aside>
        </div>

        <div className="mt-5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-10 max-lg:border-t max-lg:border-as-line max-lg:bg-white max-lg:px-4 max-lg:py-2.5 lg:max-w-[calc(100%-320px)]">
          {(error || (here && step < STEPS.length - 1 && step !== 2)) && <p role="alert" className="mb-2 text-sm font-medium text-rose-700">{error ?? here?.text}</p>}
          {short && (
            <p role="alert" className="mb-2 text-sm text-rose-700">{tr('Il vous faut {0} crédit{1} pour cette action, il vous en reste {2}.', [short.required, plural(short.required), short.available])}{' '}
              <Link href="/app/billing?topup=1" className="font-semibold underline underline-offset-2">{tr('Obtenir des crédits →')}</Link></p>
          )}
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0 || creating} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-as-line bg-white px-4 text-sm font-semibold disabled:opacity-40"><ArrowLeft className="h-4 w-4" /><span className="max-sm:sr-only">{tr('Retour')}</span></button>
            <span className="text-sm tabular-nums text-as-muted" aria-live="polite">{creating ? tr('Comptez une à deux minutes. Gardez cette page ouverte.') : cost ? tr('{0} crédit{1}', [cost, plural(cost)]) : tr('Gratuit')}</span>
            {step < STEPS.length - 1
              ? <button type="button" onClick={() => go(step + 1)} disabled={!!here} className={PRIMARY}>{tr('Continuer')}<ArrowRight className="h-4 w-4" /></button>
              : <button type="button" onClick={() => void create()} disabled={creating || blockers.length > 0} className={PRIMARY}>{creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}{creating ? tr('Création de la vidéo…') : free ? tr('Refaire la vidéo') : tr('Créer la vidéo')}</button>}
          </div>
        </div>
      </div>
      {showVerify && <VerifyEmailModal onClose={() => setShowVerify(false)} />}
    </div>
  )
}
