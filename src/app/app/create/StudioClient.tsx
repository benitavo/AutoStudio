'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, CarFront, Check, ChevronDown, ChevronUp, Clapperboard, Copy, Download, ImageIcon, Loader2, PenLine, RefreshCw, Share2, Sparkles, Undo2, X } from 'lucide-react'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { MakeOptions, YearOptions } from '@/components/app/CarFields'
import { trKey } from '@/i18n/tr-core'
import { useTr } from '@/i18n/tr'
import { LOCALE_NAMES } from '@/i18n/routing-config'
import { decorName } from '@/lib/carBackgrounds'
import { bulkDownload, slugForFile } from '@/lib/bulk-download'
import { announceCredits } from '@/lib/credits-events'
import { downloadRender, downloadUrlAsFile, markDownloaded } from '@/lib/download-file'
import { MAX_CORRECTIONS } from '@/lib/presentation-video/correction'
import { estimate, isTooLong, MAX_DETAILS, MAX_LINE_CHARS, MAX_PHOTOS, MAX_SENTENCE_CHARS, splitSentences, VIDEO_FORMATS } from '@/lib/presentation-video/plan'
import { insertAt, proposeOrder, VIDEO_VIEWS, viewOf } from '@/lib/presentation-video/scenario'
import { DESTINATIONS, HOLDS, LENGTHS, limitsOf, MAX_COVER_CHARS, MAX_NOTE_CHARS, NO_SETTINGS, SHEET_SECONDS, type Cover, type FilmLength, type MusicLevel, type Point, type ShotMove, type ShotSettings } from '@/lib/presentation-video/signature'
import { MUSICS, type MusicId } from '@/lib/presentation-video/music'
import { TEXT_STYLES, VOICES, type VoiceId } from '@/lib/presentation-video/voices'
import { newRenderId, requestRender } from '@/lib/render-request'
import { draftKeyOf, readDraft, writeDraft } from '@/lib/studio-draft'
import { cn } from '@/lib/utils'
import { modelsOf, OTHER } from '@/lib/vehicle-catalog'
import { FUELS, GEARBOXES, type FoundCar, type OwnCar } from '@/lib/vehicle-search'
import { formatPrice, wholeNumber } from '@/lib/vehicles'
import { CARD, FIELD, ICON_BUTTON, NO_CAR, PRIMARY, Thumb, toForm, type Car, type Correction, type Line, type Props, type SourcePhoto } from '../video/VideoClient'
import { AddPhotos } from './AddPhotos'
import { useBackground } from './Background'
import { CarSearch } from './CarSearch'
import { FIRST, stepsOf, STEP_NAMES, type Choices, type Goal, type StepId } from './choices'
import { addPhoto, type Decor } from './photos'
import { CHIP, GoalStep, OptionsStep } from './ProjectSteps'
import { Switch } from './Switch'

// The one way to make photos, a video, or both. One screen per question, never a technical form: every
// choice has a sensible answer already, only the pictures and the car are asked for, and what it costs
// is always in sight. What the dealer turns off is not asked about (choices.ts). The film is drawn by
// signature.server.ts.

interface StudioLine extends Line { settings: ShotSettings }
type StudioProps = Omit<Props, 'vehicle' | 'correction'> & {
  vehicle?: (NonNullable<Props['vehicle']> & { price: string }) | null
  correction?: (Omit<NonNullable<Props['correction']>, 'lines'> & { lines: StudioLine[]; captions: boolean; showMileage: boolean; sheet: boolean; price: string; length: FilmLength; voiceId: VoiceId; musicLevel: MusicLevel; musicId: MusicId; brand: boolean; cover: Cover | null; coverScene: { id: string; url: string } | null }) | null
  workspaceId: string
  logoUrl: string | null
  imageCost: number
  imageEnabled: boolean
  /** Drawing a cover, or changing something on a picture. */
  retouchCost: number
  retouchEnabled: boolean
  initialGoal: Goal | null
}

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

const SECOND = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-as-line bg-white px-4 text-sm font-semibold hover:border-accent-300 disabled:opacity-60'
/** A picture held longer than this bores: a long film asks for enough pictures. */
const LONGEST_SHOT = 8
/** Photos alone have no film to fit in. */
const MAX_ALONE = 40
const HABITS_KEY = 'virtuauto-studio-habits'
interface Draft { userId: string; done?: boolean; lines: StudioLine[]; decor: string | null; car: Car; price: string; choices: Choices; at: StepId; cover?: CoverChoice }
/** `idea` is what the writer proposes, `scene` the picture drawn for the cover, and what each was made for. */
interface CoverChoice { photoId: string | null; title: string | null; idea?: { model: string; text: string } | null; scene?: { id: string; url: string; from: string | null } | null }
const NO_COVER: CoverChoice = { photoId: null, title: null }

type Result = { photoId?: string; enhancedUrl?: string; coverUrl?: string; error?: string }

export default function StudioClient({ userId, photos: stored, initialSelection, workspaceId, logoUrl, imageCost, imageEnabled, retouchCost, retouchEnabled, initialGoal, costs, enabled, textEnabled, hasLogo, initialCredits, vehicle: stockCar = null, correction: reopened = null }: StudioProps) {
  const tr = useTr()
  const router = useRouter()
  // The photos put in on this very page, then the library's.
  const [added, setAdded] = useState<SourcePhoto[]>([])
  const photos = useMemo(() => [...added, ...stored.filter(p => !added.some(a => a.id === p.id))], [added, stored])
  const photoOf = (id: string) => photos.find(p => p.id === id)
  const decors = useMemo(() => [...new Set(photos.flatMap(p => (p.decor ? [p.decor] : [])))], [photos])
  const firstDecor = initialSelection.map(id => photoOf(id)?.decor).find(Boolean) ?? decors[0] ?? null

  const [at, setAt] = useState<StepId>(reopened ? 'finish' : 'goal')
  const [decor, setDecor] = useState(reopened ? reopened.decor : firstDecor)
  const [lines, setLines] = useState<StudioLine[]>(() => reopened?.lines ?? proposeOrder(initialSelection.flatMap(id => {
    const p = photoOf(id)
    return p && (p.kind === 'interior' || p.decor === firstDecor) ? [{ photoId: p.id, view: p.view, kind: p.kind, text: '', settings: NO_SETTINGS }] : []
  })).slice(0, MAX_PHOTOS))
  const [car, setCar] = useState<Car>(() => (stockCar ? toForm(stockCar) : reopened ? toForm(reopened.car) : NO_CAR))
  const [price, setPrice] = useState(stockCar?.price ?? reopened?.price ?? '')
  const start: Choices = { ...FIRST, video: enabled, voice: textEnabled, captions: textEnabled, ...(initialGoal === 'photos' ? { goal: 'photos', video: false } : {}) }
  const [choices, setChoices] = useState<Choices>(() => (reopened ? {
    ...FIRST, goal: 'reseaux', background: false,
    destination: DESTINATIONS.find(d => d.format === reopened.format)!.id, music: reopened.music, voice: reopened.voice && reopened.withText, captions: reopened.captions && reopened.withText,
    showMileage: reopened.showMileage, showPrice: !!reopened.price, sheet: reopened.sheet, brand: reopened.brand, coverAi: !!reopened.coverScene,
    voiceId: reopened.voiceId, musicLevel: reopened.musicLevel, musicId: reopened.musicId, length: reopened.length,
  } : start))
  const [usual, setUsual] = useState(false)
  const background = useBackground()
  const [current, setCurrent] = useState(0)
  // The cover: null means our own choice, the first picture of the outside and the car's name.
  const [cover, setCover] = useState<CoverChoice>({
    photoId: reopened?.lines.some(l => l.photoId === reopened.cover?.photoId) ? reopened.cover!.photoId : null, title: reopened?.cover?.title ?? null,
    scene: reopened?.coverScene ? { ...reopened.coverScene, from: null } : null,
  })
  const [drawing, setDrawing] = useState(false)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [wish, setWish] = useState('')
  const [zip, setZip] = useState<{ done: number; total: number } | null>(null)
  const [delivered, setDelivered] = useState(false)
  const [ownCars, setOwnCars] = useState<OwnCar[]>([])
  const [byList, setByList] = useState(false)
  const [addingCar, setAddingCar] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [waitingPhotos, setWaitingPhotos] = useState(0)
  // A picture made again: the photo it comes from, and the version it replaced.
  const sources = useRef(new Map<string, { file: File; decor: Decor }>())
  const decorOf = useRef(new Map(stored.map(p => [p.id, p.decor])))
  const [before, setBefore] = useState<Record<string, string>>({})
  const [redoing, setRedoing] = useState<string | null>(null)
  const [redoError, setRedoError] = useState<string | null>(null)
  const [shared, setShared] = useState(false)
  const [sheeting, setSheeting] = useState(false)

  const [writing, setWriting] = useState(false)
  const [textError, setTextError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credits, setCredits] = useState(initialCredits)
  const [short, setShort] = useState<{ available: number; required: number } | null>(null)
  const [video, setVideo] = useState<{ id: string; url: string; coverUrl: string | null } | null>(null)
  const [correction, setCorrection] = useState<Correction | null>(reopened?.state ?? null)
  const [showVerify, setShowVerify] = useState(false)
  const resultRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const stepsRef = useRef<HTMLElement>(null)
  // A video whose answer was lost keeps its name: asked for again, it is found, not paid twice.
  const lost = useRef<{ id: string; settings: string } | null>(null)

  const film = choices.video && enabled
  const steps = stepsOf(film, textEnabled && (choices.voice || choices.captions))
  const step = Math.max(0, steps.indexOf(at))
  const here = steps[step]
  const last = step === steps.length - 1
  const maxLines = film ? MAX_PHOTOS : MAX_ALONE
  // Photos being prepared answer after the screen has changed: they go by what is asked then.
  const filmNow = useRef(film)
  useEffect(() => { filmNow.current = film }, [film])

  // On a phone the steps do not fit side by side: the current one stays in sight.
  useEffect(() => {
    const nav = stepsRef.current
    const on = nav?.querySelector<HTMLElement>('[aria-current="step"]')
    if (nav && on) nav.scrollTo({ left: nav.scrollLeft + on.getBoundingClientRect().left - nav.getBoundingClientRect().left - 60 })
  }, [here])

  const draftKey = draftKeyOf(stockCar?.id)
  const [resumed, setResumed] = useState(false)
  const [draftRead, setDraftRead] = useState(false)
  useEffect(() => {
    if (reopened) return
    try {
      const usual = JSON.parse(localStorage.getItem(HABITS_KEY) ?? 'null') as { userId: string; choices: Choices } | null
      if (usual?.userId === userId) {
        setChoices(prev => ({ ...prev, ...usual.choices, video: enabled && usual.choices.video !== false, ...(initialGoal === 'photos' ? { goal: 'photos' as const, video: false } : {}) }))
        setUsual(true)
      }
      // A film already made is not begun again; pictures sent from elsewhere are another film, unless
      // they are some of this one's (back from buying credits).
      const kept = readDraft<Draft>(draftKey, userId)
      const draft = kept && !kept.done && (!initialSelection.length || kept.lines.some(l => initialSelection.includes(l.photoId))) ? kept : null
      if (draft) {
        if (initialSelection.length) setLines(prev => prev.map(l => draft.lines.find(d => d.photoId === l.photoId) ?? l))
        else {
          setDecor(draft.decor)
          setLines(draft.lines.filter(l => photoOf(l.photoId)))
        }
        if (!stockCar) { setCar({ ...NO_CAR, ...draft.car }); setPrice(draft.price) }
        setChoices({ ...FIRST, ...draft.choices, ...(initialSelection.length ? { video: enabled } : {}) })
        setUsual(false)
        if (draft.cover) setCover(draft.cover)
        if (draft.at in STEP_NAMES) setAt(draft.at)
        setResumed(!initialSelection.length && (draft.lines.length > 0 || !!draft.car?.make))
      }
    } catch { /* unreadable: a blank form */ }
    setDraftRead(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  useEffect(() => {
    if (!draftRead) return
    writeDraft(draftKey, { userId, done: !!video || delivered, lines, decor, car, price, choices, at, cover } satisfies Draft)
  }, [draftRead, draftKey, userId, video, delivered, lines, decor, car, price, choices, at, cover])
  useEffect(() => {
    void fetch('/api/car-models').then(r => (r.ok ? r.json() : null)).then(d => { if (Array.isArray(d?.cars)) setOwnCars(d.cars as OwnCar[]) }).catch(() => {})
  }, [])

  const models = useMemo(() => modelsOf(car.make), [car.make])
  const vehicle = {
    make: (car.make === OTHER ? car.otherMake : car.make).trim(),
    model: (car.make === OTHER || car.model === OTHER ? car.otherModel : car.model).trim(),
    year: Number(car.year),
    engine: car.engine.trim() || undefined,
    mileage: car.mileage.trim() || undefined,
    highlights: car.highlights.trim() || undefined,
    fuel: car.fuel || undefined,
    gearbox: car.gearbox || undefined,
  }
  const hasVehicle = !!(vehicle.make && vehicle.model && vehicle.year)
  const amount = wholeNumber(price)
  const withText = film && textEnabled && (choices.captions || choices.voice) && lines.some(l => l.text.trim())
  const sentences = lines.map(l => (withText ? splitSentences(l.text) : []))
  const closing = choices.sheet && (hasVehicle || (hasLogo && choices.brand))
  const holds = lines.map(l => l.settings.hold)
  // A length the pictures cannot fill bores: the film stays as long as they allow, and says so.
  const holdable = lines.length * LONGEST_SHOT + (closing ? SHEET_SECONDS : 0)
  const length: FilmLength = choices.length === 'auto' || !lines.length || Number(choices.length) <= holdable ? choices.length : LENGTHS.filter(l => l !== 'auto' && Number(l) <= holdable).at(-1) ?? 'auto'
  const limits = limitsOf(length)
  const fit = estimate(sentences, closing ? SHEET_SECONDS : 0, holds, limits)
  const tooLong = lines.length > 0 && isTooLong(sentences, closing ? SHEET_SECONDS : 0, holds, limits)
  const tooWide = sentences.flat().some(s => s.length > MAX_SENTENCE_CHARS)
  const free = !!correction && correction.left > 0 && lines.length > 0 && lines.every(l => correction.photoIds.includes(l.photoId))
  const filmCost = free ? (withText && !correction.textPaid ? costs.text : 0) : costs.video + (withText ? costs.text : 0)
  const plural = (n: number) => (n === 1 ? '' : 's')
  const destination = DESTINATIONS.find(d => d.id === choices.destination) ?? DESTINATIONS[0]
  const format = destination.format
  /** A film holds ten pictures at most, its outside in one decor; photos alone, any. */
  const forFilm = (all: StudioLine[]) => {
    const place = decor ?? all.map(l => photoOf(l.photoId)?.decor).find(Boolean) ?? null
    return proposeOrder(all.filter(l => l.kind === 'interior' || photoOf(l.photoId)?.decor === place)).slice(0, MAX_PHOTOS)
  }
  const choose = (patch: Partial<Choices>) => {
    if (patch.video && !film) setLines(forFilm)
    setChoices(prev => ({ ...prev, ...patch }))
  }
  const coverLine = lines.find(l => l.photoId === cover.photoId) ?? lines.find(l => l.kind === 'exterior') ?? lines[0]
  // Drawn for the picture still chosen, and of the car seen from outside: a cabin has no scene to light.
  const coverAi = film && choices.coverAi && retouchEnabled && coverLine?.kind === 'exterior'
  const scene = coverAi && cover.scene && (cover.scene.from === null || cover.scene.from === coverLine.photoId) ? cover.scene : null
  const cost = film ? filmCost + (coverAi && !scene ? retouchCost : 0) : 0
  // The text asked for and not written yet is announced all the same: the price never rises on the way.
  const wordsDue = film && textEnabled && (choices.voice || choices.captions) && !withText
  const announced = cost + (wordsDue && !last && !(free && correction?.textPaid) ? costs.text : 0)
  const coverTitle = cover.title ?? (cover.idea?.model === vehicle.model ? cover.idea.text : null) ?? (hasVehicle ? `${vehicle.make} ${vehicle.model}`.slice(0, MAX_COVER_CHARS) : '')
  const language = choices.language ?? tr.locale
  const refreshCredits = async () => {
    if (credits === null) return
    const me = await fetch('/api/me').then(r => r.json()).catch(() => null)
    if (typeof me?.creditsRemaining === 'number') { setCredits(me.creditsRemaining); announceCredits(me.creditsRemaining) }
  }

  const viewName = (line: Pick<Line, 'view' | 'kind'>) => {
    const view = viewOf(line.view)
    return view && view.kind === line.kind ? tr(view.label) : line.kind === 'interior' ? tr('Intérieur') : tr('Extérieur')
  }
  const toggle = (p: SourcePhoto) => setLines(prev => {
    if (prev.some(l => l.photoId === p.id)) return prev.filter(l => l.photoId !== p.id)
    if (prev.length >= maxLines) return prev
    const line: StudioLine = { photoId: p.id, view: p.view, kind: p.kind, text: '', settings: NO_SETTINGS }
    const at = insertAt(prev, line)
    return [...prev.slice(0, at), line, ...prev.slice(at)]
  })
  const decorChoice: Decor | null = choices.background && imageEnabled
    ? { slug: background.slug, custom: background.slug === 'custom' ? background.custom : null, logo: choices.brand && background.logo && logoUrl ? background.place : null, inside: choices.inside } : null
  /** A photo just prepared joins the film, in its place; another decor starts the outside over. */
  const join = (p: SourcePhoto, file: File, made: Decor | null) => {
    if (made && p.kind === 'exterior') sources.current.set(p.id, { file, decor: made })
    decorOf.current.set(p.id, p.decor)
    setAdded(prev => [p, ...prev])
    if (p.kind === 'exterior') setDecor(p.decor)
    setDelivered(false)
    setLines(prev => {
      const kept = p.kind === 'interior' || !filmNow.current ? prev : prev.filter(l => l.kind === 'interior' || decorOf.current.get(l.photoId) === p.decor)
      if (kept.length >= (filmNow.current ? MAX_PHOTOS : MAX_ALONE) || kept.some(l => l.photoId === p.id)) return kept
      const line: StudioLine = { photoId: p.id, view: p.view, kind: p.kind, text: '', settings: NO_SETTINGS }
      const at = insertAt(kept, line)
      return [...kept.slice(0, at), line, ...kept.slice(at)]
    })
  }
  /** A new version takes a picture's place; the one before stays at hand. */
  const replace = (line: StudioLine, photo: SourcePhoto) => {
    const source = sources.current.get(line.photoId)
    if (source) sources.current.set(photo.id, source)
    decorOf.current.set(photo.id, photo.decor)
    setAdded(prev => [photo, ...prev])
    setBefore(prev => ({ ...prev, [photo.id]: line.photoId }))
    setLines(prev => prev.map(l => (l.photoId === line.photoId ? { ...l, photoId: photo.id } : l)))
    if (cover.photoId === line.photoId) setCover(prev => ({ ...prev, photoId: photo.id }))
    setDelivered(false)
  }
  /** The image model over one of our pictures: a change the dealer describes, or the cover's scene. */
  const drawOver = async (photoId: string, ask: { instruction: string } | { cover: true }): Promise<{ id: string; url: string } | { error: string | null }> => {
    if (credits !== null && credits < retouchCost) { setShort({ available: credits, required: retouchCost }); return { error: null } }
    try {
      const res = await fetch('/api/retouch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, photoId, ...ask }) })
      const data = await res.json().catch(() => null) as { photoId?: string; enhancedUrl?: string; error?: string; available?: number; required?: number } | null
      if (res.ok && data?.photoId && data.enhancedUrl) return { id: data.photoId, url: data.enhancedUrl }
      if (data?.error === 'insufficient_credits') { setShort({ available: data.available ?? 0, required: data.required ?? retouchCost }); return { error: null } }
      if (data?.error === 'email_not_verified') { setShowVerify(true); return { error: null } }
      return { error: tr(data?.error ?? 'Cette image n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.') }
    } catch {
      return { error: tr('La connexion a été coupée. Si l’image a abouti, elle est dans « Mes rendus ».') }
    } finally {
      void refreshCredits()
    }
  }
  const retouch = async (line: StudioLine) => {
    const from = photoOf(line.photoId)
    if (!from || !wish.trim() || redoing) return
    setRedoError(null)
    setShort(null)
    setRedoing(line.photoId)
    const made = await drawOver(line.photoId, { instruction: wish.trim() })
    setRedoing(null)
    if ('id' in made) { replace(line, { ...from, id: made.id, url: made.url }); setWish('') } else setRedoError(made.error)
  }
  /** Null when it could not be drawn; the reason is then on screen. */
  const drawCover = async (): Promise<string | null> => {
    if (!coverLine) return null
    setCoverError(null)
    setDrawing(true)
    const made = await drawOver(coverLine.photoId, { cover: true })
    setDrawing(false)
    if ('id' in made) { setCover(prev => ({ ...prev, scene: { ...made, from: coverLine.photoId } })); return made.id }
    setCoverError(made.error)
    return null
  }
  /** One picture rendered again from its photo, the others untouched; the one before stays at hand. */
  const redo = async (line: StudioLine) => {
    const source = sources.current.get(line.photoId)
    if (!source || redoing) return
    setRedoError(null)
    setShort(null)
    if (credits !== null && credits < imageCost) { setShort({ available: credits, required: imageCost }); return }
    setRedoing(line.photoId)
    const made = await addPhoto(source.file, source.decor, workspaceId, stockCar?.id)
    setRedoing(null)
    if (made.photo) replace(line, made.photo)
    else if (made.code === 'insufficient_credits') setShort({ available: made.available ?? 0, required: made.required ?? imageCost })
    else if (made.code === 'email_not_verified') setShowVerify(true)
    else setRedoError(tr(made.error ?? 'Cette photo n’a pas pu être préparée, aucun crédit n’a été consommé.'))
    void refreshCredits()
  }
  /** The two versions change places: either can come back. */
  const swapBack = (line: StudioLine) => {
    const other = before[line.photoId]
    if (!other) return
    setBefore(prev => { const next = { ...prev, [other]: line.photoId }; delete next[line.photoId]; return next })
    setLines(prev => prev.map(l => (l.photoId === line.photoId ? { ...l, photoId: other } : l)))
    if (cover.photoId === line.photoId) setCover(prev => ({ ...prev, photoId: other }))
  }
  const pickCar = (found: FoundCar) => {
    const { own } = found
    setCar(prev => ({
      ...toForm({ make: found.make, model: found.model, year: found.year ?? '', engine: own?.engine ?? '', fuel: own?.fuel ?? '', gearbox: own?.gearbox ?? '' }),
      mileage: prev.mileage, highlights: prev.highlights,
    }))
  }
  const move = (i: number, by: -1 | 1) => { setLines(prev => { const next = [...prev]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next }); setCurrent(i + by) }
  const change = (i: number, patch: Partial<StudioLine>) => setLines(prev => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const set = (i: number, patch: Partial<ShotSettings>) => setLines(prev => prev.map((l, j) => (j === i ? { ...l, settings: { ...l.settings, ...patch } } : l)))
  const missing = EXPECTED.filter(e => !lines.some(l => e.views.includes(l.view ?? ''))).map(e => tr(e.label)).concat(lines.some(l => l.kind === 'interior') ? [] : [tr('intérieur')])

  // What keeps the result from being made, and the screen where it is put right.
  const blockers: { step: StepId; text: string }[] = [
    ...(film || decorChoice ? [] : [{ step: 'options' as const, text: tr('Activez le fond ou la vidéo pour continuer.') }]),
    ...(preparing ? [{ step: 'photos' as const, text: tr('Des photos sont encore en préparation.') }] : []),
    ...(lines.length || preparing ? [] : [{ step: 'photos' as const, text: waitingPhotos ? tr('Préparez les photos choisies pour continuer.') : tr('Choisissez au moins une photo de la voiture.') }]),
    ...(!film ? [] : [
      ...(hasVehicle ? [] : [{ step: 'car' as const, text: tr('Choisissez la marque, le modèle et l’année.') }]),
      ...(amount === undefined ? [{ step: 'car' as const, text: tr('Le prix n’est pas valide.') }] : []),
      ...(withText && tooWide ? [{ step: 'words' as const, text: tr('Une phrase est trop longue pour l’écran d’un téléphone. Raccourcissez-la.') }] : []),
      ...(!tooLong ? [] : length === 'auto' ? [{ step: withText ? 'words' as const : 'photos' as const, text: tr('Ce texte dure plus de 35 secondes. Raccourcissez-le.') }]
        : [{ step: 'goal' as const, text: tr('Trop d’images ou de texte pour {0} secondes. Retirez-en, ou choisissez une durée plus longue.', [length]) }]),
    ]),
  ]
  const blocked = blockers.find(b => b.step === here)
  const go = (to: StepId) => { setAt(to); setError(null); setWish(''); topRef.current?.scrollIntoView({ block: 'start' }) }

  const writeText = async (only?: number) => {
    setWriting(true)
    setTextError(null)
    try {
      const res = await fetch('/api/presentation-video/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicle, lines: lines.map(l => ({ photoId: l.photoId, view: l.view })), locale: language, template: 'signature', style: choices.style, business: choices.business, length, sheet: choices.sheet }),
      })
      const data = await res.json().catch(() => null) as { error?: string; lines?: unknown; cover?: unknown } | null
      if (data?.error === 'email_not_verified') setShowVerify(true)
      else if (!res.ok || !Array.isArray(data?.lines)) setTextError(tr(data?.error ?? 'Le texte n’a pas pu être généré. Réessayez, ou écrivez le vôtre.'))
      else {
        const written = data.lines as unknown[]
        if (typeof data.cover === 'string' && data.cover) { const text = data.cover; setCover(prev => ({ ...prev, idea: { model: vehicle.model, text } })) }
        setLines(prev => prev.map((l, i) => (only !== undefined && only !== i ? l : { ...l, text: typeof written[i] === 'string' ? written[i] as string : '' })))
      }
    } catch {
      setTextError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setWriting(false)
    }
  }

  const remember = () => { try { localStorage.setItem(HABITS_KEY, JSON.stringify({ userId, choices })) } catch { /* private mode */ } }
  const carName = [vehicle.make, vehicle.model, vehicle.year || ''].filter(Boolean).join(' ')
  const fullOf = (l: StudioLine) => photoOf(l.photoId)!.full ?? photoOf(l.photoId)!.url
  const photoName = (l: StudioLine) => `${slugForFile([carName || stockCar?.title || 'virtuauto', viewName(l)].join(' '))}.${/^data:image\/jpe?g|\.jpe?g($|\?)/i.test(fullOf(l).slice(0, 400)) ? 'jpg' : 'png'}`
  const savePhotos = async () => {
    if (zip || !lines.length) return
    setError(null)
    setZip({ done: 0, total: lines.length })
    try {
      const { failed } = await bulkDownload(lines.map(l => ({ id: l.photoId, url: fullOf(l), filename: photoName(l) })), (done, total) => setZip({ done, total }))
      // A downloaded render is kept past the 30-day purge.
      lines.filter(l => !failed.includes(l.photoId)).forEach(l => markDownloaded(l.photoId))
      if (failed.length) setError(tr('Le téléchargement a échoué. Réessayez.'))
      else { setDelivered(true); remember() }
    } catch {
      setError(tr('Le téléchargement a échoué. Réessayez.'))
    } finally {
      setZip(null)
    }
  }

  const create = async () => {
    if (creating || blockers.length) return
    setError(null)
    setShort(null)
    if (credits !== null && credits < cost) { setShort({ available: credits, required: cost }); return }
    setCreating(true)
    // Drawn first: the film carries it, and nothing else is paid if it fails.
    const sceneId = !coverAi ? null : scene?.id ?? await drawCover()
    if (coverAi && !sceneId) { setCreating(false); return }
    const request = {
      template: 'signature',
      lines: lines.map(l => ({ photoId: l.photoId, view: l.view, text: withText ? l.text.trim() : '', settings: l.settings })),
      format, music: choices.music, voice: withText && choices.voice, captions: choices.captions,
      vehicle, vehicleId: stockCar?.id, locale: language,
      length, voiceId: choices.voiceId, musicLevel: choices.musicLevel, musicId: choices.musicId, brand: choices.brand, cover: coverLine ? { photoId: sceneId ?? coverLine.photoId, title: coverTitle } : null,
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
      if (data?.error === 'insufficient_credits') { setShort({ available: data.available ?? 0, required: data.required ?? filmCost }); return }
      if (data?.error === 'email_not_verified') { setShowVerify(true); return }
      const result = answer.kind === 'recovered' ? answer.result : data?.results?.[0]
      if (!result?.enhancedUrl || !result.photoId) { setError(tr(result?.error ?? data?.error ?? 'La vidéo n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.')); return }
      setVideo({ id: result.photoId, url: result.enhancedUrl, coverUrl: result.coverUrl ?? null })
      setShared(false)
      setCorrection({
        videoId: result.photoId, photoIds: free ? correction.photoIds : lines.map(l => l.photoId),
        textPaid: withText || (free && correction.textPaid), left: data?.correctionsLeft ?? (free ? correction.left - 1 : MAX_CORRECTIONS),
      })
      remember()
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
      await refreshCredits()
    } finally {
      setCreating(false)
    }
  }

  const download = () => {
    if (!video) return
    void downloadRender({ id: video.id, url: video.url, filename: `virtuauto-video-${slugForFile(`${vehicle.make} ${vehicle.model} ${vehicle.year}`)}.mp4` }).catch(() => setError(tr('Le téléchargement a échoué. Réessayez.')))
  }

  const saveCover = () => {
    if (!video?.coverUrl) return
    void downloadUrlAsFile(video.coverUrl, `virtuauto-couverture-${slugForFile(`${vehicle.make} ${vehicle.model} ${vehicle.year}`)}.jpg`).catch(() => setError(tr('Le téléchargement a échoué. Réessayez.')))
  }
  const share = async () => {
    if (!video) return
    try {
      if (navigator.share) await navigator.share({ title: `${vehicle.make} ${vehicle.model} ${vehicle.year}`, url: video.url })
      else { await navigator.clipboard.writeText(video.url); setShared(true) }
    } catch (err) {
      // Closed without choosing: nothing to say.
      if ((err as Error)?.name !== 'AbortError') setError(tr('Le partage a échoué. Téléchargez la vidéo, puis envoyez-la.'))
    }
  }
  /** The car's sheet, from which its page for buyers is put online: its pictures and its film go with it. */
  const makeSheet = async () => {
    if (!video || sheeting) return
    setSheeting(true)
    try {
      const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const res = await post('/api/vehicles', {
        make: vehicle.make, model: vehicle.model, year: vehicle.year, engine: vehicle.engine ?? '', highlights: vehicle.highlights ?? '', price: amount ?? null, mileage: wholeNumber(car.mileage) ?? null,
      })
      const data = await res.json().catch(() => null) as { id?: string; error?: string } | null
      if (!res.ok || !data?.id) { setError(tr(data?.error ?? 'La fiche n’a pas pu être créée. Réessayez.')); return }
      const attached = await post(`/api/vehicles/${data.id}/photos`, { add: [...lines.map(l => l.photoId), video.id], cover: coverLine?.photoId })
      if (!attached.ok) { setError(tr('La fiche est créée, mais ses photos n’ont pas pu y être jointes. Ajoutez-les depuis « Mon parc ».')); return }
      router.push(`/app/vehicles/${data.id}`)
    } catch {
      setError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setSheeting(false)
    }
  }
  /** The next car with the same settings: only its photos and its name are asked for. */
  const another = () => {
    if (stockCar || reopened) {
      writeDraft(draftKeyOf(), { userId, lines: [], decor, car: NO_CAR, price: '', choices, at: 'photos' } satisfies Draft)
      router.push('/app/create')
      return
    }
    blank()
    go('photos')
  }
  const blank = () => {
    setVideo(null); setCorrection(null); setLines([]); setCar(NO_CAR); setPrice(''); setCover(NO_COVER); setCoverError(null); setDelivered(false); setByList(false); setCurrent(0); setBefore({}); setResumed(false)
  }

  const shown = lines[Math.min(current, Math.max(0, lines.length - 1))]
  const index = shown ? lines.indexOf(shown) : 0
  const shownPhoto = shown && photoOf(shown.photoId)
  const tile = (p: SourcePhoto) => {
    const position = lines.findIndex(l => l.photoId === p.id) + 1
    const name = viewName(p)
    const full = !position && lines.length >= maxLines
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

  /** A picture made again, changed in a few words, or its earlier version taken back. */
  const versions = shown && (
    <div className="mt-3 rounded-xl border border-as-line px-4 py-2">
      <div className="flex flex-wrap items-center gap-x-4">
        {sources.current.has(shown.photoId) && (
          <button type="button" onClick={() => void redo(shown)} disabled={!!redoing} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-amber hover:text-as-ink disabled:opacity-60">
            {redoing === shown.photoId ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{redoing === shown.photoId ? tr('Image en cours…') : tr('Refaire cette image · {0} crédit{1}', [imageCost, plural(imageCost)])}
          </button>
        )}
        {before[shown.photoId] && <button type="button" onClick={() => swapBack(shown)} disabled={!!redoing} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-amber hover:text-as-ink disabled:opacity-60"><Undo2 className="h-4 w-4" />{tr('Reprendre l’autre version')}</button>}
      </div>
      {retouchEnabled && (
        <form onSubmit={e => { e.preventDefault(); void retouch(shown) }} className="flex flex-col gap-2 py-1.5 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-medium">{tr('Changer un détail de cette image')}<input value={wish} maxLength={300} disabled={!!redoing} onChange={e => setWish(e.target.value)} placeholder={tr('Enlever le reflet sur le pare-brise')} className={cn(FIELD, 'mt-1.5')} /></label>
          <button type="submit" disabled={!wish.trim() || !!redoing} className={cn(SECOND, 'justify-center')}>{redoing === shown.photoId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{tr('Retoucher · {0} crédit{1}', [retouchCost, plural(retouchCost)])}</button>
        </form>
      )}
      {correction && <p className="w-full pb-1 text-xs text-as-muted">{tr('Avec une nouvelle image, la vidéo refaite compte comme une nouvelle vidéo.')}</p>}
      {redoError && <p role="alert" className="w-full pb-1 text-sm text-rose-700">{redoError}</p>}
    </div>
  )

  const screens: Record<StepId, () => ReactNode> = {
    goal: () => <GoalStep choices={choices} choose={choose} language={language} videoEnabled={enabled} />,

    options: () => (
      <OptionsStep choices={choices} choose={choose} background={background} logoUrl={logoUrl} imageEnabled={imageEnabled} videoEnabled={enabled} textEnabled={textEnabled} coverEnabled={retouchEnabled} costs={{ image: imageCost, video: costs.video, text: costs.text, cover: retouchCost }} locked={preparing} />
    ),

    photos: () => <div>
      {photos.length > 0 && <h3 className="mt-7 font-display text-lg font-bold">{tr('Vos images prêtes')}</h3>}
      {film && decors.length > 1 && (
        <div role="group" aria-label={tr('Décor des images prêtes')} className="mt-3 flex flex-wrap gap-2">
          {decors.map(name => (
            <button key={name} type="button" aria-pressed={decor === name} onClick={() => { if (name !== decor) { setDecor(name); setLines(prev => prev.filter(l => l.kind === 'interior')) } }} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', decor === name ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>{tr(name)}</button>
          ))}
        </div>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">{photos.filter(p => !film || p.kind === 'interior' || p.decor === decor).map(tile)}</ul>
      {film && lines.length > 0 && missing.length > 0 && <p role="status" className="mt-4 text-sm text-as-muted">{tr('Il manque une vue : {0}. La vidéo se fait quand même.', [missing.join(', ')])}</p>}
      {film && length !== choices.length && <p role="status" className="mt-1 text-sm text-as-muted">{tr('Pour {0} secondes, ajoutez des images : avec {1}, la vidéo sera plus courte.', [choices.length, lines.length])}</p>}
    </div>,

    car: () => <div>
      <h2 className="font-display text-2xl font-bold">{tr('Quelle est cette voiture ?')}</h2>
      <p className="mt-1 text-[15px] text-as-muted">{tr('Un champ laissé vide n’apparaît pas dans la vidéo. Rien n’est inventé.')}</p>
      <div className="mt-4"><CarSearch own={ownCars} adding={addingCar} onAdding={setAddingCar} onOwn={added => setOwnCars(prev => [added, ...prev.filter(c => c.make !== added.make || c.model !== added.model || c.engine !== added.engine)])} onPick={pickCar} /></div>
      {!car.make && !byList && !addingCar && <button type="button" onClick={() => setByList(true)} className="mt-2 min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Choisir dans les listes')}</button>}
      {(car.make || byList) && !addingCar && <div className="mt-4 grid grid-cols-2 gap-3 border-t border-as-line pt-4">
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
        <label className="text-sm font-medium">{tr('Carburant')}<select value={car.fuel} onChange={e => setCar({ ...car, fuel: e.target.value })} className={cn(FIELD, 'mt-1.5')}><option value="">–</option>{FUELS.map(f => <option key={f} value={f}>{tr(f)}</option>)}</select></label>
        <label className="text-sm font-medium">{tr('Boîte')}<select value={car.gearbox} onChange={e => setCar({ ...car, gearbox: e.target.value })} className={cn(FIELD, 'mt-1.5')}><option value="">–</option>{GEARBOXES.map(g => <option key={g} value={g}>{tr(g)}</option>)}</select></label>
        <label className="text-sm font-medium">{tr('Kilométrage')}<input value={car.mileage} maxLength={MAX_DETAILS.mileage} onChange={e => setCar({ ...car, mileage: e.target.value })} placeholder={tr('42 000 km')} className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="text-sm font-medium">{tr('Prix')}<input value={price} inputMode="numeric" maxLength={12} onChange={e => setPrice(e.target.value)} placeholder="12 990 €" className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="col-span-2 text-sm font-medium">{tr('Points forts de cette voiture')}<textarea rows={2} value={car.highlights} maxLength={MAX_DETAILS.highlights} onChange={e => setCar({ ...car, highlights: e.target.value })} placeholder={tr('Première main, toit ouvrant, carnet à jour')} className={cn(FIELD, 'mt-1.5 h-auto py-2.5 leading-snug')} /></label>
      </div>}
      {hasVehicle && !addingCar && (
        <div className="mt-4 border-t border-as-line">
      <Switch on={choices.sheet} onChange={sheet => choose({ sheet })} title={tr('Fiche de la voiture à la fin')}>{choices.brand ? tr('Ses caractéristiques, votre logo et votre téléphone.') : tr('Ses caractéristiques, sans votre marque.')}</Switch>
      <Switch on={choices.showPrice} disabled={!choices.sheet || !amount} onChange={showPrice => choose({ showPrice })} title={tr('Afficher le prix')}>{amount ? formatPrice(amount, tr) : tr('Aucun prix saisi')}</Switch>
      <Switch on={choices.showMileage} disabled={!choices.sheet || !vehicle.mileage} onChange={showMileage => choose({ showMileage })} title={tr('Afficher le kilométrage')}>{vehicle.mileage ?? tr('Aucun kilométrage saisi')}</Switch>
        </div>
      )}
    </div>,

    words: () => <div>
      <h2 className="font-display text-2xl font-bold">{tr('Que dit la vidéo ?')}</h2>
      <p className="mt-1 text-[15px] text-as-muted">{tr('Une phrase courte par image, écrite d’après la voiture. Corrigez ce que vous voulez.')}</p>
      {textEnabled ? (
        <>
          <div role="radiogroup" aria-label={tr('Style du texte')} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TEXT_STYLES.map(t => (
              <label key={t.id} className={CHIP(choices.style === t.id)}>
                <input type="radio" name="text-style" checked={choices.style === t.id} onChange={() => choose({ style: t.id })} className="sr-only" />
                <span className="block text-sm font-semibold">{tr(t.label)}</span>
                <span className="block text-xs leading-tight text-as-muted">{tr(t.about)}</span>
              </label>
            ))}
          </div>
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
        </>
      ) : <p className="mt-4 text-sm text-as-muted">{tr('La création de textes est momentanément indisponible.')}</p>}
    </div>,

    pictures: () => <div>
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
          {versions}
        </div>
      )}
    </div>,

    finish: () => (!film ? (
      <div>
        <h2 className="font-display text-2xl font-bold">{lines.length ? tr('Vos photos sont prêtes') : tr('Vos photos')}</h2>
        <p className="mb-4 mt-1 text-[15px] text-as-muted">{tr('Téléchargez-les ensemble, ou touchez-en une pour la refaire ou la retoucher.')}</p>
        {strip}
        {shown && shownPhoto && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- the whole picture, at its own proportions */}
            <img src={shownPhoto.full ?? shownPhoto.url} alt={viewName(shown)} className="mt-3 block w-full rounded-xl bg-as-ink" />
            <button type="button" onClick={() => void downloadRender({ id: shown.photoId, url: fullOf(shown), filename: photoName(shown) }).catch(() => setError(tr('Le téléchargement a échoué. Réessayez.')))} className={cn(SECOND, 'mt-3')}><Download className="h-4 w-4" />{tr('Télécharger cette photo')}</button>
            {versions}
          </>
        )}
        {lines.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-as-line pt-5">
            {enabled && <button type="button" onClick={() => { choose({ video: true, ...(choices.goal === 'photos' ? { goal: 'reseaux', destination: 'reel' } : {}) }); go('car') }} className={SECOND}><Clapperboard className="h-4 w-4" />{tr('En faire aussi une vidéo · {0} crédits', [costs.video])}</button>}
            {stockCar && <Link href={`/app/vehicles/${stockCar.id}`} className={SECOND}><CarFront className="h-4 w-4" />{tr('Ouvrir la fiche de la voiture')}</Link>}
            <button type="button" onClick={another} className={SECOND}><Copy className="h-4 w-4" />{tr('Passer à une autre voiture')}</button>
          </div>
        )}
        {blockers.length > 0 && <Todo blockers={blockers} go={go} />}
      </div>
    ) : <div>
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
      {coverLine && (
        <div className="mt-5">
          <p className="text-sm font-semibold">{tr('Couverture')}</p>
          <p className="mb-2 text-sm text-as-muted">{tr('L’étiquette de votre vidéo : l’image que l’on voit avant de la lancer. Le prix s’y ajoute si vous l’affichez.')}</p>
          <div role="group" aria-label={tr('Image de couverture')} className="flex gap-2 overflow-x-auto pb-2">
            {lines.map((l, i) => (
              <button key={l.photoId} type="button" onClick={() => setCover(prev => ({ ...prev, photoId: l.photoId }))} aria-pressed={l === coverLine} aria-label={tr('Image {0} : {1}', [i + 1, viewName(l)])} className={cn('relative block h-16 w-[5.4rem] shrink-0 overflow-hidden rounded-lg border-2', l === coverLine ? 'border-as-action' : 'border-transparent')}><Thumb url={photoOf(l.photoId)!.url} className="absolute inset-0" /></button>
            ))}
          </div>
          {choices.coverAi && retouchEnabled && (coverAi ? (
            <div className="mb-3 mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-as-line p-3">
              {scene && <Thumb url={scene.url} className="h-20 w-28 shrink-0 rounded-lg" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{scene ? tr('Votre couverture créée par IA') : tr('Couverture créée par IA')}</p>
                <p className="text-sm text-as-muted">{scene ? tr('Vérifiez que la voiture est bien la vôtre avant de publier.') : tr('Elle se fait toute seule avec la vidéo. Vous pouvez la voir dès maintenant.')}</p>
                {coverError && <p role="alert" className="mt-1 text-sm text-rose-700">{coverError}</p>}
              </div>
              <button type="button" onClick={() => void drawCover()} disabled={drawing} className={SECOND}>{drawing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{drawing ? tr('Image en cours…') : scene ? tr('En créer une autre · {0} crédit{1}', [retouchCost, plural(retouchCost)]) : tr('La créer · {0} crédit{1}', [retouchCost, plural(retouchCost)])}</button>
              {scene && <button type="button" onClick={() => choose({ coverAi: false })} className="min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Garder l’image de la vidéo')}</button>}
            </div>
          ) : <p className="mb-2 text-sm text-as-muted">{tr('Choisissez une photo de l’extérieur pour la couverture créée par IA.')}</p>)}
          <label className="mt-1 block text-sm font-medium">{tr('Titre de la couverture')}<input value={coverTitle} maxLength={MAX_COVER_CHARS} onChange={e => setCover(prev => ({ ...prev, title: e.target.value }))} className={cn(FIELD, 'mt-1.5')} /></label>
        </div>
      )}
      <dl className="mt-5 divide-y divide-as-line border-y border-as-line text-sm">
        {([
          [tr('Images'), String(lines.length), 'photos'],
          [tr('Décor'), decor ? tr(decor) : '–', 'options'],
          [tr('Langue'), LOCALE_NAMES[language], 'goal'],
          [tr('Textes'), !withText ? tr('Sans') : choices.captions ? tr('À l’écran') : tr('Dits par la voix'), 'options'],
          [tr('Voix'), withText && choices.voice ? tr(VOICES.find(v => v.id === choices.voiceId)!.label) : tr('Sans'), 'options'],
          [tr('Musique'), choices.music ? tr(MUSICS.find(m => m.id === choices.musicId)!.label) : tr('Sans'), 'options'],
          [tr('Marque'), choices.brand ? tr('Oui') : tr('Sans'), 'options'],
          [tr('Durée'), tr('environ {0} secondes', [Math.round(fit.seconds)]), 'goal'],
          [tr('Coût maximum'), cost ? tr('{0} crédit{1}', [cost, plural(cost)]) : tr('Gratuit'), null],
        ] as const).map(([k, v, to]) => (
          <div key={k} className="flex min-h-11 items-center justify-between gap-4">
            <dt className="text-as-muted">{k}</dt>
            <dd className="flex items-center gap-3 text-right font-semibold tabular-nums">{v}{to && <button type="button" onClick={() => go(to)} aria-label={tr('Modifier : {0}', [k])} className="flex h-11 w-9 items-center justify-center text-as-amber hover:text-as-ink"><PenLine className="h-4 w-4" /></button>}</dd>
          </div>
        ))}
      </dl>
      {wordsDue && lines.length > 0 && <p role="status" className="mt-3 text-sm">{tr('Aucun texte n’est écrit : la vidéo se fera sans voix ni textes.')}{' '}<button type="button" onClick={() => go('words')} className="min-h-11 font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Écrire les textes')}</button></p>}
      <p className="mt-2 text-xs text-as-muted">{tr('En cas d’échec, vos crédits vous sont rendus automatiquement.')}</p>
      {blockers.length > 0 && <Todo blockers={blockers} go={go} />}
    </div>),
  }

  const frame = VIDEO_FORMATS[format]
  // Dropped on the home page, or sent from the library or a car's sheet: said before their screen comes.
  const ready = waitingPhotos || (initialSelection.length && !reopened && !video ? lines.length : 0)
  // Beside the questions about the film, once it has a picture.
  const preview = film && !!shownPhoto && here !== 'goal' && here !== 'options'
  const said = shown ? splitSentences(shown.text)[0] : ''
  return (
    <div className="min-h-screen bg-as-cream pb-28 text-as-ink lg:pb-12">
      <div ref={topRef} className="max-w-[1200px] scroll-mt-4 px-4 py-6 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="font-display text-[clamp(1.7rem,4vw,2.4rem)] font-bold leading-[1.1]">{stockCar ? tr('Photos et vidéo : {0}', [stockCar.title]) : tr('Créer')}</h1>
        </div>

        {resumed && !video && (
          <p role="status" className="mt-1 text-sm text-as-muted">{tr('Votre projet commencé est repris.')}{' '}
            <button type="button" onClick={() => { blank(); setChoices(start); go('goal') }} className="min-h-11 font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Repartir de zéro')}</button>
          </p>
        )}
        {usual && !resumed && here === 'goal' && (
          <p role="status" className="mt-1 text-sm text-as-muted">{tr('Vos réglages de la dernière fois sont repris.')}{' '}
            <button type="button" onClick={() => { setChoices(start); setUsual(false) }} className="min-h-11 font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Réglages de départ')}</button>
          </p>
        )}
        {ready > 0 && steps.indexOf(here) < 2 && <p role="status" className="mt-1 text-sm text-as-muted">{ready === 1 ? tr('Votre photo vous attend à l’étape Photos.') : tr('Vos {0} photos vous attendent à l’étape Photos.', [ready])}</p>}
        <nav ref={stepsRef} aria-label={tr('Étapes')} className="mt-3 overflow-x-auto">
          <ol className="flex min-w-max gap-1.5">
            {steps.map((id, i) => {
              const done = i < step && !blockers.some(b => b.step === id)
              return (
                <li key={id}>
                  <button type="button" onClick={() => go(id)} disabled={creating} aria-current={i === step ? 'step' : undefined} className={cn('inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold', i === step ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line bg-white hover:border-accent-300')}>
                    {done ? <Check className="h-4 w-4" /> : <span className="tabular-nums">{i + 1}</span>}{tr(id === 'finish' && !film ? 'Téléchargement' : STEP_NAMES[id])}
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
              <button type="button" onClick={download} className={PRIMARY}><Download className="h-4 w-4" />{tr('Télécharger la vidéo')}</button>
            </div>
            <video key={video.id} src={video.url} poster={video.coverUrl ?? undefined} controls autoPlay muted loop playsInline className="mx-auto mt-4 max-h-[70vh] max-w-full rounded-img bg-as-ink" />
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {video.coverUrl && <button type="button" onClick={saveCover} className={SECOND}><ImageIcon className="h-4 w-4" />{tr('Télécharger la couverture')}</button>}
              {video.url.startsWith('https:') && <button type="button" onClick={() => void share()} className={SECOND}><Share2 className="h-4 w-4" />{shared ? tr('Lien copié') : tr('Partager')}</button>}
              {stockCar ? <Link href={`/app/vehicles/${stockCar.id}`} className={SECOND}><CarFront className="h-4 w-4" />{tr('Ouvrir la fiche de la voiture')}</Link>
                : <button type="button" onClick={() => void makeSheet()} disabled={sheeting} className={SECOND}>{sheeting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CarFront className="h-4 w-4" />}{tr('Créer la page de la voiture')}</button>}
              <button type="button" onClick={another} className={SECOND}><Copy className="h-4 w-4" />{tr('Dupliquer pour une autre voiture')}</button>
            </div>
            {correction && correction.left > 0 && <p className="mt-3 text-center text-sm font-medium">{tr('Un mot, un mouvement ou le format à changer ? Revenez à l’étape voulue et refaites-la gratuitement : {0} correction{1} possible{1}.', [correction.left, plural(correction.left)])}</p>}
          </section>
        )}

        <div className={cn('mt-5 grid gap-5 lg:items-start', preview ? 'lg:grid-cols-[1fr_300px]' : 'max-w-[860px]')}>
          <section className={cn(CARD, 'min-w-0')}>
            <fieldset disabled={creating} className="min-w-0">
              {here === 'photos' && (
                <>
                  <h2 className="font-display text-2xl font-bold">{tr('Quelles photos de la voiture ?')}</h2>
                  <p className="mt-1 text-[15px] text-as-muted">{film ? tr('Jusqu’à 10 images de la même voiture, dans un seul décor. Elles se rangent toutes seules.') : tr('Toutes celles de votre annonce, extérieur et intérieur.')}</p>
                  <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="text-as-muted">{tr('Fond')}</span>
                    <span className="font-semibold">{decorChoice ? tr(decorName(decorChoice.slug)) : tr('Fond d’origine gardé')}</span>
                    <button type="button" onClick={() => go('options')} className="min-h-11 px-1 font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Changer')}</button>
                  </p>
                </>
              )}
              {/* Kept in place from one screen to the next: its photos go on being prepared. */}
              <div hidden={here !== 'photos'} className="mt-2">
                <AddPhotos workspaceId={workspaceId} vehicleId={stockCar?.id} decor={decorChoice} imageCost={imageCost} credits={credits} onAdded={join} onShort={setShort} onVerify={() => setShowVerify(true)} onBusy={setPreparing} onWaiting={setWaitingPhotos} onSpent={() => void refreshCredits()} />
              </div>
              {screens[here]()}
            </fieldset>
          </section>

          {preview && <aside aria-label={tr('Aperçu')} className="lg:sticky lg:top-6">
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
          </aside>}
        </div>

        <div className={cn('mt-5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-10 max-lg:border-t max-lg:border-as-line max-lg:bg-white max-lg:px-4 max-lg:py-2.5', preview ? 'lg:max-w-[calc(100%-320px)]' : 'lg:max-w-[860px]')}>
          {(error || (blocked && !last && here !== 'words')) && <p role="alert" className="mb-2 text-sm font-medium text-rose-700">{error ?? blocked?.text}</p>}
          {short && (
            <p role="alert" className="mb-2 text-sm text-rose-700">{tr('Il vous faut {0} crédit{1} pour cette action, il vous en reste {2}.', [short.required, plural(short.required), short.available])}{' '}
              <Link href="/app/billing?topup=1" className="font-semibold underline underline-offset-2">{tr('Obtenir des crédits →')}</Link></p>
          )}
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => go(steps[step - 1])} disabled={step === 0 || creating} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-as-line bg-white px-4 text-sm font-semibold disabled:opacity-40"><ArrowLeft className="h-4 w-4" /><span className="max-sm:sr-only">{tr('Retour')}</span></button>
            <span className="text-sm tabular-nums text-as-muted" aria-live="polite">{creating ? (drawing ? tr('Création de la couverture…') : tr('Comptez une à deux minutes. Gardez cette page ouverte.')) : !film ? '' : announced ? tr('Vidéo : {0} crédit{1}', [announced, plural(announced)]) : tr('Gratuit')}</span>
            {!last
              ? <button type="button" onClick={() => go(steps[step + 1])} disabled={!!blocked} className={PRIMARY}>{tr('Continuer')}<ArrowRight className="h-4 w-4" /></button>
              : !film ? <button type="button" onClick={() => void savePhotos()} disabled={!lines.length || !!zip} className={PRIMARY}>{zip ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{zip ? `${zip.done}/${zip.total}` : tr('Tout télécharger')}</button>
              : <button type="button" onClick={() => void create()} disabled={creating || blockers.length > 0} className={PRIMARY}>{creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}{creating ? tr('Création de la vidéo…') : free ? tr('Refaire la vidéo') : tr('Créer la vidéo')}</button>}
          </div>
        </div>
      </div>
      {showVerify && <VerifyEmailModal onClose={() => setShowVerify(false)} />}
    </div>
  )
}

/** What is left to do, each line leading to its screen. */
function Todo({ blockers, go }: { blockers: { step: StepId; text: string }[]; go: (to: StepId) => void }) {
  return (
    <ul className="mt-4 space-y-1">
      {blockers.map(b => <li key={b.text}><button type="button" onClick={() => go(b.step)} className="min-h-11 text-left text-sm font-semibold text-rose-700 underline underline-offset-2">{b.text}</button></li>)}
    </ul>
  )
}
