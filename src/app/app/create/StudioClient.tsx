'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronUp, Clapperboard, Copy, Download, ImageIcon, Loader2, PenLine, RefreshCw, Share2, Sparkles, Undo2, X } from 'lucide-react'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { makeGroups, modelGroups, yearGroups } from '@/components/app/CarFields'
import { Select } from '@/components/app/Select'
import { trKey } from '@/i18n/tr-core'
import { useTr } from '@/i18n/tr'
import { bulkDownload, slugForFile } from '@/lib/bulk-download'
import { ANALYTICS_EVENTS, trackEvent } from '@/lib/analytics/client'
import { announceCredits } from '@/lib/credits-events'
import { downloadRender, downloadUrlAsFile, markDownloaded } from '@/lib/download-file'
import { MAX_CORRECTIONS } from '@/lib/presentation-video/correction'
import { estimate, isTooLong, MAX_DETAILS, MAX_LINE_CHARS, MAX_PHOTOS, MAX_SENTENCE_CHARS, splitSentences, VIDEO_FORMATS } from '@/lib/presentation-video/plan'
import { insertAt, proposeOrder, VIDEO_VIEWS, viewOf } from '@/lib/presentation-video/scenario'
import { DESTINATIONS, HOLDS, LENGTHS, limitsOf, MAX_COVER_CHARS, MAX_NOTE_CHARS, NO_SETTINGS, SHEET_SECONDS, type Cover, type FilmLength, type MusicLevel, type Point, type ShotMove, type ShotSettings } from '@/lib/presentation-video/signature'
import { type MusicId } from '@/lib/presentation-video/music'
import { TEXT_STYLES, type VoiceId } from '@/lib/presentation-video/voices'
import { newRenderId, requestRender } from '@/lib/render-request'
import { draftKeyOf, readDraft, writeDraft } from '@/lib/studio-draft'
import { cn } from '@/lib/utils'
import { OTHER } from '@/lib/vehicle-catalog'
import { FUELS, GEARBOXES, type FoundCar, type OwnCar } from '@/lib/vehicle-search'
import { formatPrice, wholeNumber } from '@/lib/vehicles'
import { CARD, FIELD, ICON_BUTTON, NO_CAR, PRIMARY, Thumb, toForm, type Car, type Correction, type Line, type Props, type SourcePhoto } from '../video/VideoClient'
import { AddPhotos } from './AddPhotos'
import { useBackground } from './Background'
import { CarSearch } from './CarSearch'
import { FIRST, GOALS, type Choices, type Goal, type SectionId } from './choices'
import { OWN_PLACE_SLUG } from '@/lib/carBackgrounds'
import { addPhoto, type Decor } from './photos'
import { Making, type Job, type Step } from './Making'
import { BackgroundSection, BrandSection, CHIP, GoalSection, TITLE, VideoSection } from './Sections'
import { Switch } from './Switch'

// The one way to make photos, a video, or both, all on one page: every choice has a sensible answer
// already, only the photos and the car are asked for, and one button does the rest in a row (photos,
// texts, film), with what it costs always in sight. What the dealer turns off is not asked about
// (choices.ts); the finer settings stay folded. The film is drawn by signature.server.ts.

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
  /** On a paid plan: out of credits, it tops up where a free account subscribes. */
  paying: boolean
  emailVerified: boolean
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
interface Draft { userId: string; done?: boolean; lines: StudioLine[]; decor: string | null; car: Car; price: string; choices: Choices; cover?: CoverChoice }
/** `idea` is what the writer proposes, `scene` the picture drawn for the cover, and what each was made for. */
interface CoverChoice { photoId: string | null; title: string | null; idea?: { model: string; text: string } | null; scene?: { id: string; url: string; from: string | null } | null }
const NO_COVER: CoverChoice = { photoId: null, title: null }

type Result = { photoId?: string; enhancedUrl?: string; coverUrl?: string; error?: string }

/** Pictures already made shown at first: an account holds hundreds, of other cars mostly. */
const READY_SHOWN = 12

export default function StudioClient({ userId, photos: stored, initialSelection, workspaceId, logoUrl, imageCost, imageEnabled, retouchCost, retouchEnabled, initialGoal, paying, emailVerified, costs, enabled, textEnabled, hasLogo, initialCredits, vehicle: stockCar = null, correction: reopened = null }: StudioProps) {
  const tr = useTr()
  const router = useRouter()
  // The photos put in on this very page, then the library's.
  const [added, setAdded] = useState<SourcePhoto[]>([])
  const photos = useMemo(() => [...added, ...stored.filter(p => !added.some(a => a.id === p.id))], [added, stored])
  const photoOf = (id: string) => photos.find(p => p.id === id)
  const decors = useMemo(() => [...new Set(photos.flatMap(p => (p.decor ? [p.decor] : [])))], [photos])
  const firstDecor = initialSelection.map(id => photoOf(id)?.decor).find(Boolean) ?? decors[0] ?? null

  const [decor, setDecor] = useState(reopened ? reopened.decor : firstDecor)
  const [lines, setLines] = useState<StudioLine[]>(() => reopened?.lines ?? proposeOrder(initialSelection.flatMap(id => {
    const p = photoOf(id)
    return p && (p.kind === 'interior' || p.decor === firstDecor) ? [{ photoId: p.id, view: p.view, kind: p.kind, text: '', settings: NO_SETTINGS }] : []
  })).slice(0, MAX_PHOTOS))
  const [car, setCar] = useState<Car>(() => (stockCar ? toForm(stockCar) : reopened ? toForm(reopened.car) : NO_CAR))
  const [price, setPrice] = useState(stockCar?.price ?? reopened?.price ?? '')
  const asGoal: Partial<Choices> = initialGoal ? { goal: initialGoal, ...GOALS.find(g => g.id === initialGoal)!.sets } : {}
  const wanted: Partial<Choices> = { ...asGoal, ...(asGoal.video ? { video: enabled } : {}) }
  const start: Choices = { ...FIRST, video: enabled, voice: textEnabled, captions: textEnabled, ...wanted }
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
  const [waiting, setWaiting] = useState({ count: 0, cost: 0 })
  const sendPhotos = useRef<(() => Promise<boolean>) | null>(null)
  /** What the one button is doing: the photos, then the texts, then the film. */
  const [job, setJob] = useState<Job | null>(null)
  const [stage, setStage] = useState<'photos' | 'words' | 'film' | null>(null)
  const [allReady, setAllReady] = useState(false)
  const [opened, setOpened] = useState<Set<string>>(new Set(initialSelection.length || reopened ? ['library'] : []))
  // A picture made again: the photo it comes from, and the version it replaced.
  const sources = useRef(new Map<string, { file: File; decor: Decor }>())
  const decorOf = useRef(new Map(stored.map(p => [p.id, p.decor])))
  const [before, setBefore] = useState<Record<string, string>>({})
  const [redoing, setRedoing] = useState<string | null>(null)
  const [redoError, setRedoError] = useState<string | null>(null)
  const [shared, setShared] = useState(false)

  const [writing, setWriting] = useState(false)
  const [textError, setTextError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The button was pressed with something missing: it is said in red, until it is there. */
  const [asked, setAsked] = useState(false)
  const [credits, setCredits] = useState(initialCredits)
  const [short, setMissing] = useState<{ available: number; required: number } | null>(null)
  const [account, setAccount] = useState({ paying, verified: emailVerified })
  const [video, setVideo] = useState<{ id: string; url: string; coverUrl: string | null } | null>(null)
  const [correction, setCorrection] = useState<Correction | null>(reopened?.state ?? null)
  const [showVerify, setShowVerify] = useState(false)
  const resultRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  // A video whose answer was lost keeps its name: asked for again, it is found, not paid twice.
  const lost = useRef<{ id: string; settings: string } | null>(null)

  const film = choices.video && enabled
  const maxLines = film ? MAX_PHOTOS : MAX_ALONE
  // Photos being prepared answer after the screen has changed: they go by what is asked then.
  const filmNow = useRef(film)
  useEffect(() => { filmNow.current = film }, [film])

  const draftKey = draftKeyOf(stockCar?.id)
  const [resumed, setResumed] = useState(false)
  const [draftRead, setDraftRead] = useState(false)
  useEffect(() => {
    if (reopened) return
    try {
      const usual = JSON.parse(localStorage.getItem(HABITS_KEY) ?? 'null') as { userId: string; choices: Choices } | null
      if (usual?.userId === userId) {
        setChoices(prev => ({ ...prev, ...usual.choices, video: enabled && usual.choices.video !== false, ...wanted }))
        setUsual(true)
      }
      // A film already made is not begun again; pictures sent from elsewhere are another film, unless
      // they are some of this one's (back from buying credits).
      const kept = readDraft<Draft>(draftKey, userId)
      // A form left blank is no project: it does not bring back a film its account cannot pay.
      const begun = !!kept && (kept.lines.length > 0 || !!kept.car?.make)
      const draft = kept && !kept.done && (begun || !initialGoal) && (!initialSelection.length || kept.lines.some(l => initialSelection.includes(l.photoId))) ? kept : null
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
        setResumed(!initialSelection.length && (draft.lines.length > 0 || !!draft.car?.make))
      }
    } catch { /* unreadable: a blank form */ }
    setDraftRead(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  useEffect(() => {
    if (!draftRead) return
    writeDraft(draftKey, { userId, done: !!video || delivered, lines, decor, car, price, choices, cover } satisfies Draft)
  }, [draftRead, draftKey, userId, video, delivered, lines, decor, car, price, choices, cover])
  useEffect(() => {
    void fetch('/api/car-models').then(r => (r.ok ? r.json() : null)).then(d => { if (Array.isArray(d?.cars)) setOwnCars(d.cars as OwnCar[]) }).catch(() => {})
  }, [])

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
  // A photo still to prepare makes it another film.
  const free = !!correction && correction.left > 0 && !waiting.count && lines.length > 0 && lines.every(l => correction.photoIds.includes(l.photoId))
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
  // Photos not prepared yet will give one its picture: its price is announced before, not on the way.
  const coverDue = film && choices.coverAi && retouchEnabled && (!coverLine || coverLine.kind === 'exterior') && !scene
  const cost = film ? filmCost + (coverDue ? retouchCost : 0) : 0
  // The text asked for and not written yet is announced all the same: the price never rises on the way.
  const wordsDue = film && textEnabled && (choices.voice || choices.captions) && !withText
  const filmDue = cost + (wordsDue && !(free && correction?.textPaid) ? costs.text : 0)
  const total = waiting.cost + filmDue
  const coverTitle = cover.title ?? (cover.idea?.model === vehicle.model ? cover.idea.text : null) ?? (hasVehicle ? `${vehicle.make} ${vehicle.model}`.slice(0, MAX_COVER_CHARS) : '')
  const language = choices.language ?? tr.locale
  // Written in one language, then another chosen: the sentences are written again before the film,
  // which was read in French over a Portuguese choice (31/12/2026). A sentence typed since counts as
  // the dealer's own, in the language he chose.
  const [writtenIn, setWrittenIn] = useState<string | null>(null)
  const otherLanguage = film && withText && writtenIn !== null && writtenIn !== language
  const unfold = (id: string) => setOpened(prev => (prev.has(id) ? prev : new Set(prev).add(id)))
  const refreshCredits = async () => {
    if (credits === null) return
    const me = await fetch('/api/me').then(r => r.json()).catch(() => null)
    if (typeof me?.creditsRemaining !== 'number') return
    setCredits(me.creditsRemaining)
    announceCredits(me.creditsRemaining)
    setAccount({ paying: me.plan !== 'FREE', verified: !!me.emailVerified })
    setMissing(prev => (prev && me.creditsRemaining >= prev.required ? null : prev))
  }
  /** Not enough credits. `here`: stopped by this page, where the server sees nothing of it. */
  const setShort = (missing: { available: number; required: number } | null, here = false) => {
    if (missing && here) trackEvent(ANALYTICS_EVENTS.OUT_OF_CREDITS, { workspaceId, featureKey: film ? 'presentationVideo' : 'imageGeneration', ...missing, remainingCredits: missing.available })
    // Buying is refused to an address not confirmed: that comes first.
    if (missing && !account.verified) { setShowVerify(true); return }
    setMissing(missing)
  }
  // Credits are bought in another tab, this one keeping its photos: the balance is read again on return.
  const waitingForCredits = !!short || !account.verified
  const refresh = useRef(refreshCredits)
  useEffect(() => { refresh.current = refreshCredits })
  useEffect(() => {
    if (!waitingForCredits) return
    const back = () => { if (document.visibilityState === 'visible') void refresh.current() }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back) }
  }, [waitingForCredits])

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
    ? { slug: background.slug, custom: background.slug === 'custom' ? background.custom : null, logo: choices.brand && background.logo && logoUrl ? background.place : null, inside: choices.inside, ...(film ? { frame: format } : {}) }
    : film && choices.whole && imageEnabled ? { slug: OWN_PLACE_SLUG, custom: null, logo: null, frame: format } : null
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
    if (credits !== null && credits < retouchCost) { setShort({ available: credits, required: retouchCost }, true); return { error: null } }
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
    if (credits !== null && credits < imageCost) { setShort({ available: credits, required: imageCost }, true); return }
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

  // What keeps the result from being made, and the part of the page where it is put right.
  const blockers: { at: SectionId; text: string }[] = [
    ...(film || decorChoice ? [] : [{ at: 'background' as const, text: tr('Activez le fond ou la vidéo pour continuer.') }]),
    ...(lines.length || waiting.count ? [] : [{ at: 'photos' as const, text: tr('Choisissez au moins une photo de la voiture.') }]),
    ...(!film ? [] : [
      ...(hasVehicle ? [] : [{ at: 'car' as const, text: tr('Choisissez la marque, le modèle et l’année.') }]),
      ...(amount === undefined ? [{ at: 'car' as const, text: tr('Le prix n’est pas valide.') }] : []),
      ...(withText && tooWide ? [{ at: 'words' as const, text: tr('Une phrase est trop longue pour l’écran d’un téléphone. Raccourcissez-la.') }] : []),
      ...(!tooLong ? [] : length === 'auto' ? [{ at: withText ? 'words' as const : 'photos' as const, text: tr('Ce texte dure plus de 35 secondes. Raccourcissez-le.') }]
        : [{ at: 'video' as const, text: tr('Trop d’images ou de texte pour {0} secondes. Retirez-en, ou choisissez une durée plus longue.', [length]) }]),
    ]),
  ]
  const go = (to: SectionId) => {
    unfold(to)
    // Once it is drawn, open.
    window.setTimeout(() => document.getElementById(`creer-${to}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  const stopAt = (blocker: { at: SectionId }) => { setAsked(true); go(blocker.at) }

  /** False when nothing came; the reason is then on screen. */
  const writeText = async (only?: number): Promise<boolean> => {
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
        if (only === undefined) setWrittenIn(language)
        if (typeof data.cover === 'string' && data.cover) { const text = data.cover; setCover(prev => ({ ...prev, idea: { model: vehicle.model, text } })) }
        setLines(prev => prev.map((l, i) => (only !== undefined && only !== i ? l : { ...l, text: typeof written[i] === 'string' ? written[i] as string : '' })))
        return true
      }
    } catch {
      setTextError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setWriting(false)
    }
    return false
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
    if (creating) return
    if (blockers.length) { stopAt(blockers[0]); return }
    setError(null)
    setShort(null)
    if (credits !== null && credits < cost) { setShort({ available: credits, required: cost }, true); return }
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
      price: choices.showPrice ? amount ?? null : null, perDay: choices.business === 'location', showMileage: choices.showMileage, sheet: choices.sheet,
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

  // Each part of the work starts from what the one before it left on the page.
  const now = useRef({ film, wordsDue: wordsDue || otherLanguage, writeText, create })
  useEffect(() => { now.current = { film, wordsDue: wordsDue || otherLanguage, writeText, create } })
  /** The one button: the photos, the texts not written yet, then the film. It stops at what fails. */
  const run = async () => {
    if (stage || creating || preparing) return
    setError(null)
    setShort(null)
    if (blockers.length) { stopAt(blockers[0]); return }
    setAsked(false)
    // All of it is asked of the balance first: photos paid for a film that cannot follow help nobody.
    if (credits !== null && credits < total) { setShort({ available: credits, required: total }, true); return }
    const drawn = () => new Promise(done => window.setTimeout(done, 60))
    const steps: Step[] = [...(waiting.count ? ['photos' as const] : []), ...(wordsDue || otherLanguage ? ['words' as const] : []), ...(coverDue ? ['cover' as const] : []), ...(film ? ['film' as const] : [])]
    setJob({ steps, photos: waiting.count, from: Date.now() })
    window.setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    try {
      if (waiting.count) {
        setStage('photos')
        if (!await sendPhotos.current?.()) { setError(tr('Des photos n’ont pas pu être préparées. Relancez, ou retirez-les.')); go('photos'); return }
        await drawn()
        if (!now.current.film) { go('pictures'); return }
      }
      if (now.current.wordsDue) {
        setStage('words')
        if (!await now.current.writeText()) { setError(tr('Les textes n’ont pas pu être écrits. Relancez, ou éteignez la voix et les textes.')); go('words'); return }
        await drawn()
      }
      setStage('film')
      await now.current.create()
    } finally {
      setStage(null)
      setJob(null)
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
  /** The next car with the same settings: only its photos and its name are asked for. */
  const another = () => {
    if (stockCar || reopened) {
      writeDraft(draftKeyOf(), { userId, lines: [], decor, car: NO_CAR, price: '', choices } satisfies Draft)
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
          <span className="absolute bottom-1.5 left-1.5 mr-1.5 rounded bg-as-ink/80 px-1.5 py-0.5 text-left text-[11px] font-medium text-as-cream">{name}</span>
          <span className={cn('absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums', position ? 'border-as-action bg-as-action text-as-ink' : 'border-white bg-as-ink/30')}>{position || ''}</span>
        </button>
      </li>
    )
  }

  const missingViews = film && lines.length > 0 && missing.length > 0 && <p role="status" className="mt-4 text-sm text-as-muted">{tr('Il manque une vue : {0}. La vidéo se fait quand même.', [missing.join(', ')])}</p>
  /** The pictures already made that this film can take: the latest first, the others on demand. */
  const ready = photos.filter(p => !film || p.kind === 'interior' || p.decor === decor)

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

  const busy = creating || !!stage
  /** A finer setting, folded until it is wanted: what happens without it is said beside its name. */
  const folded = (id: SectionId | 'library', title: string, about: string, inside: ReactNode, card = true) => (
    <details id={`creer-${id}`} open={opened.has(id)} onToggle={e => { const on = e.currentTarget.open; setOpened(prev => { if (prev.has(id) === on) return prev; const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next }) }} className={cn('group scroll-mt-4', card ? CARD : 'mt-5 border-t border-as-line pt-3')}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <span><span className={cn('block', card ? TITLE : 'text-[15px] font-semibold')}>{title}</span><span className="mt-0.5 block text-sm text-as-muted">{about}</span></span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-as-amber transition-transform group-open:rotate-180" />
      </summary>
      <div className="pt-4">{inside}</div>
    </details>
  )
  const part = (id: SectionId | 'goal' | 'brand', label: string, inside: ReactNode) => <section id={`creer-${id}`} aria-label={label} className={cn(CARD, 'min-w-0 scroll-mt-4')}>{inside}</section>
  const wordsWanted = film && textEnabled && (choices.voice || choices.captions)

  const frame = VIDEO_FORMATS[format]
  const preview = film && !!shownPhoto
  const progress = drawing ? tr('Création de la couverture…') : stage === 'photos' || preparing ? tr('Photos en préparation : encore {0}', [waiting.count])
    : stage === 'words' ? tr('Écriture des textes…') : creating ? tr('Vidéo en cours : une à deux minutes. Gardez cette page ouverte.') : null
  const said = shown ? splitSentences(shown.text)[0] : ''
  return (
    <div className="min-h-screen bg-as-cream pb-40 text-as-ink lg:pb-12">
      <div ref={topRef} className="mx-auto max-w-[1400px] scroll-mt-4 px-4 py-6 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="font-display text-[clamp(1.7rem,4vw,2.4rem)] font-bold leading-[1.1]">{stockCar ? tr('Photos et vidéo : {0}', [stockCar.title]) : tr('Créer')}</h1>
        </div>

        {resumed && !video && (
          <p role="status" className="mt-1 text-sm text-as-muted">{tr('Votre projet commencé est repris.')}{' '}
            <button type="button" onClick={() => { blank(); setChoices(start) }} className="min-h-11 font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Repartir de zéro')}</button>
          </p>
        )}
        {usual && !resumed && !reopened && (
          <p role="status" className="mt-1 text-sm text-as-muted">{tr('Vos réglages de la dernière fois sont repris.')}{' '}
            <button type="button" onClick={() => { setChoices(start); setUsual(false) }} className="min-h-11 font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Réglages de départ')}</button>
          </p>
        )}
        {job && (
          <section aria-label={tr('Création en cours')} className={cn(CARD, 'mt-5')}>
            <Making job={job} now={drawing ? 'cover' : stage ?? job.steps[0]} left={waiting.count} pictures={lines.map(l => photoOf(l.photoId)?.url).filter(url => !!url) as string[]} />
          </section>
        )}
        {video && !job && (
          <section ref={resultRef} aria-label={tr('Votre vidéo')} className={cn(CARD, 'mt-5 scroll-mt-4')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">{tr('Votre vidéo est prête')}</h2>
              <button type="button" onClick={download} className={PRIMARY}><Download className="h-4 w-4" />{tr('Télécharger la vidéo')}</button>
            </div>
            <video key={video.id} src={video.url} poster={video.coverUrl ?? undefined} controls autoPlay muted loop playsInline className="mx-auto mt-4 max-h-[70vh] max-w-full rounded-img bg-as-ink" />
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {video.coverUrl && <button type="button" onClick={saveCover} className={SECOND}><ImageIcon className="h-4 w-4" />{tr('Télécharger la couverture')}</button>}
              {video.url.startsWith('https:') && <button type="button" onClick={() => void share()} className={SECOND}><Share2 className="h-4 w-4" />{shared ? tr('Lien copié') : tr('Partager')}</button>}
              <button type="button" onClick={another} className={SECOND}><Copy className="h-4 w-4" />{tr('Dupliquer pour une autre voiture')}</button>
            </div>
            {correction && correction.left > 0 && <p className="mt-3 text-center text-sm font-medium">{tr('Un mot, un mouvement ou le format à changer ? Changez-le ci-dessous et refaites-la gratuitement : {0} correction{1} possible{1}.', [correction.left, plural(correction.left)])}</p>}
          </section>
        )}

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            {part('goal', tr('Objectif'), <GoalSection choices={choices} choose={choose} videoEnabled={enabled} />)}

            {part('photos', tr('Photos'), <>
              <h2 className={TITLE}>{tr('Les photos de la voiture')}</h2>
              <p className="mb-3 mt-1 text-sm text-as-muted">{film ? tr('Jusqu’à 10 images de la même voiture, dans un seul décor. Elles se rangent toutes seules.') : tr('Toutes celles de votre annonce, extérieur et intérieur.')}</p>
              <AddPhotos workspaceId={workspaceId} vehicleId={stockCar?.id} decor={decorChoice} imageCost={imageCost} credits={credits} sender={sendPhotos} alone={film} onAdded={join} onShort={setShort} onVerify={() => setShowVerify(true)} onBusy={setPreparing} onWaiting={setWaiting} onSpent={() => void refreshCredits()} />
              {lines.length > 0 && film && !opened.has('library') && (
                <div className="mt-5">
                  <h3 className="text-[15px] font-semibold">{tr('Les images de la vidéo')}</h3>
                  <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">{lines.map(l => photoOf(l.photoId)).filter(p => !!p).map(tile)}</ul>
                  {missingViews}
                </div>
              )}
              {photos.length > 0 && folded('library', tr('Ou partir d’images déjà faites'), lines.length ? tr('{0} image{1} choisie{1}', [lines.length, plural(lines.length)]) : tr('Sans rien déposer : touchez celles à utiliser.'), <>
      {film && decors.length > 1 && (
        <div role="group" aria-label={tr('Décor des images prêtes')} className="mt-3 flex flex-wrap gap-2">
          {decors.map(name => (
            <button key={name} type="button" aria-pressed={decor === name} onClick={() => { if (name !== decor) { setDecor(name); setLines(prev => prev.filter(l => l.kind === 'interior')) } }} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium', decor === name ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>{tr(name)}</button>
          ))}
        </div>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">{(allReady ? ready : ready.filter((p, i) => i < READY_SHOWN || lines.some(l => l.photoId === p.id))).map(tile)}</ul>
      {!allReady && ready.length > READY_SHOWN && <button type="button" onClick={() => setAllReady(true)} className={cn(SECOND, 'mt-3 w-full justify-center')}>{tr('Voir toutes les images ({0})', [ready.length])}</button>}
      {missingViews}
      {film && length !== choices.length && <p role="status" className="mt-1 text-sm text-as-muted">{tr('Pour {0} secondes, ajoutez des images : avec {1}, la vidéo sera plus courte.', [choices.length, lines.length])}</p>}
              </>, false)}
            </>)}

            {!film && lines.length > 0 && part('pictures', tr('Vos photos'), <>
        <h2 className={TITLE}>{tr('Vos photos sont prêtes')}</h2>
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
            <button type="button" onClick={another} className={SECOND}><Copy className="h-4 w-4" />{tr('Passer à une autre voiture')}</button>
          </div>
        )}
            </>)}

            {film && part('car', tr('Voiture'), <>
      <h2 className={TITLE}>{tr('Quelle est cette voiture ?')}</h2>
      <p className="mt-1 text-sm text-as-muted">{tr('Un champ laissé vide n’apparaît pas dans la vidéo. Rien n’est inventé.')}</p>
      <div className="mt-4"><CarSearch own={ownCars} adding={addingCar} onAdding={setAddingCar} onOwn={added => setOwnCars(prev => [added, ...prev.filter(c => c.make !== added.make || c.model !== added.model || c.engine !== added.engine)])} onPick={pickCar} /></div>
      {!car.make && !byList && !addingCar && <button type="button" onClick={() => setByList(true)} className="mt-2 min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Choisir dans les listes')}</button>}
      {(car.make || byList) && !addingCar && <div className="mt-4 grid grid-cols-2 gap-3 border-t border-as-line pt-4">
        <label className="col-span-2 text-sm font-medium">{tr('Marque')}
          <Select label={tr('Marque')} value={car.make} onChange={make => setCar({ ...car, make, model: '', otherModel: '', year: '' })} groups={makeGroups(tr)} placeholder={tr('Choisir')} className="mt-1.5" />
          {car.make === OTHER && <input value={car.otherMake} maxLength={40} onChange={e => setCar({ ...car, otherMake: e.target.value })} aria-label={tr('Autre marque')} placeholder={tr('Autre marque')} className={cn(FIELD, 'mt-2')} />}
        </label>
        <label className="text-sm font-medium">{tr('Modèle')}
          {car.make !== OTHER && <Select label={tr('Modèle')} value={car.model} disabled={!car.make} onChange={model => setCar({ ...car, model, otherModel: '', year: '' })} groups={modelGroups(tr, car.make)} placeholder={tr('Choisir')} className="mt-1.5" />}
          {(car.make === OTHER || car.model === OTHER) && <input value={car.otherModel} maxLength={40} onChange={e => setCar({ ...car, otherModel: e.target.value })} aria-label={tr('Autre modèle')} placeholder={tr('Autre modèle')} className={cn(FIELD, 'mt-2')} />}
        </label>
        <label className="text-sm font-medium">{tr('Année')}
          <Select label={tr('Année')} value={car.year} disabled={!car.model && car.make !== OTHER} onChange={year => setCar({ ...car, year })} groups={yearGroups(tr, car.make, car.model)} placeholder={tr('Choisir')} className="mt-1.5" />
        </label>
        <label className="col-span-2 text-sm font-medium">{tr('Motorisation')}<input value={car.engine} maxLength={MAX_DETAILS.engine} onChange={e => setCar({ ...car, engine: e.target.value })} placeholder={tr('1.5 BlueHDi 130')} className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="text-sm font-medium">{tr('Carburant')}<Select label={tr('Carburant')} value={car.fuel} onChange={fuel => setCar({ ...car, fuel })} groups={[{ options: [{ value: '', label: tr('Non précisé') }, ...FUELS.map(v => ({ value: v, label: tr(v) }))] }]} className="mt-1.5" /></label>
        <label className="text-sm font-medium">{tr('Boîte')}<Select label={tr('Boîte')} value={car.gearbox} onChange={gearbox => setCar({ ...car, gearbox })} groups={[{ options: [{ value: '', label: tr('Non précisé') }, ...GEARBOXES.map(v => ({ value: v, label: tr(v) }))] }]} className="mt-1.5" /></label>
        <label className="text-sm font-medium">{tr('Kilométrage')}<input value={car.mileage} maxLength={MAX_DETAILS.mileage} onChange={e => setCar({ ...car, mileage: e.target.value })} placeholder={tr('42 000 km')} className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="text-sm font-medium">{choices.business === 'location' ? tr('Prix par jour') : tr('Prix')}<input value={price} inputMode="numeric" maxLength={12} onChange={e => setPrice(e.target.value)} placeholder="12 990 €" className={cn(FIELD, 'mt-1.5')} /></label>
        <label className="col-span-2 text-sm font-medium">{tr('Points forts de cette voiture')}<textarea rows={2} value={car.highlights} maxLength={MAX_DETAILS.highlights} onChange={e => setCar({ ...car, highlights: e.target.value })} placeholder={tr('Première main, toit ouvrant, carnet à jour')} className={cn(FIELD, 'mt-1.5 h-auto py-2.5 leading-snug')} /></label>
      </div>}
      {hasVehicle && !addingCar && (
        <div className="mt-4 border-t border-as-line">
      <Switch on={choices.sheet} onChange={sheet => choose({ sheet })} title={tr('Fiche de la voiture à la fin')}>{choices.brand ? tr('Ses caractéristiques, votre logo et votre téléphone.') : tr('Ses caractéristiques, sans votre marque.')}</Switch>
      <Switch on={choices.showPrice} disabled={!choices.sheet || !amount} onChange={showPrice => choose({ showPrice })} title={tr('Afficher le prix')}>{amount ? (choices.business === 'location' ? tr('{0} / jour', [formatPrice(amount, tr)]) : formatPrice(amount, tr)) : tr('Aucun prix saisi')}</Switch>
      <Switch on={choices.showMileage} disabled={!choices.sheet || !vehicle.mileage} onChange={showMileage => choose({ showMileage })} title={tr('Afficher le kilométrage')}>{vehicle.mileage ?? tr('Aucun kilométrage saisi')}</Switch>
        </div>
      )}
            </>)}
            {part('background', tr('Fond'), <BackgroundSection choices={choices} choose={choose} background={background} film={film} imageEnabled={imageEnabled} imageCost={imageCost} locked={preparing} />)}
            {part('video', tr('Vidéo'), <VideoSection choices={choices} choose={choose} language={language} videoEnabled={enabled} textEnabled={textEnabled} coverEnabled={retouchEnabled} costs={{ video: costs.video, text: costs.text, cover: retouchCost }} />)}
            {part('brand', tr('Marque'), <BrandSection choices={choices} choose={choose} background={background} logoUrl={logoUrl} changing={!!decorChoice && choices.background} film={film} locked={preparing} />)}

            {wordsWanted && folded('words', tr('Textes de la vidéo'), withText ? tr('Une phrase par image. Corrigez ce que vous voulez.') : tr('Écrits tout seuls à la création, d’après la voiture. Ouvrez pour les lire avant.'), <>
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
                    <textarea rows={2} value={l.text} maxLength={MAX_LINE_CHARS} onFocus={() => setCurrent(i)} onChange={e => { change(i, { text: e.target.value }); if (writtenIn) setWrittenIn(language) }} aria-label={tr('Phrase de l’image {0}', [i + 1])} aria-invalid={long} placeholder={tr('La phrase dite sur cette image.')} className={cn(FIELD, 'h-auto py-2 leading-snug', long && 'border-rose-400')} />
                    {long && <p className="mt-1 text-xs font-semibold text-rose-700">{tr('Phrase trop longue : {0} caractères au plus.', [MAX_SENTENCE_CHARS])}</p>}
                    {l.text.trim() && <button type="button" disabled={writing || !hasVehicle} onClick={() => void writeText(i)} className="mt-1 min-h-8 text-xs font-medium text-as-amber hover:text-as-ink disabled:opacity-50">{tr('Proposer une autre phrase')}</button>}
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      ) : <p className="mt-4 text-sm text-as-muted">{tr('La création de textes est momentanément indisponible.')}</p>}
            </>)}
            {film && lines.length > 0 && folded('pictures', tr('Plans : ordre, mouvements et détails'), tr('Tout est déjà réglé. Ouvrez pour changer une image.'), <>
      {strip}
      {shown && shownPhoto && (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <Select label={tr('Vue de l’image {0}', [index + 1])} value={VIDEO_VIEWS.some(v => v.id === shown.view && v.kind === shown.kind) ? shown.view! : ''} onChange={view => change(index, { view })} groups={[{ options: VIDEO_VIEWS.filter(v => v.kind === shown.kind).map(v => ({ value: v.id, label: tr(v.label) })) }]} placeholder={tr('Choisir la vue')} className="min-w-0 max-w-[15rem] flex-1" />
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
              <Select label={tr('Durée')} value={String(shown.settings.hold ?? '')} onChange={hold => set(index, { hold: hold ? Number(hold) : null })} groups={[{ options: [{ value: '', label: tr('Automatique') }, ...HOLDS.map(h => ({ value: String(h), label: tr('{0} s au moins', [h]) }))] }]} className="mt-1.5 min-w-[10rem]" />
            </label>
          </div>
          {shown.settings.point && <button type="button" onClick={() => set(index, { point: null, note: '' })} className="mt-1 min-h-11 text-sm font-medium text-as-amber hover:text-as-ink">{tr('Retirer le détail')}</button>}
          {versions}
        </div>
      )}
            </>)}
            {film && coverLine && folded('cover', tr('Couverture de la vidéo'), tr('L’image que l’on voit avant de lancer la vidéo. Elle est déjà choisie.'), (
        <div>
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
            ))}
          </fieldset>

          <aside aria-label={tr('Aperçu et prix')} className="lg:sticky lg:top-6">
            <div className={cn(CARD, 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-10 max-lg:rounded-none max-lg:border-x-0 max-lg:border-b-0 max-lg:px-4 max-lg:py-2.5')}>
              <dl className="mb-3 space-y-1.5 border-b border-as-line pb-3 text-sm max-lg:hidden">
                {([
                  [tr('Photos'), waiting.count + lines.length ? (waiting.cost ? tr('{0} crédit{1}', [waiting.cost, plural(waiting.cost)]) : tr('Gratuit')) : '–'],
                  ...(film ? [[tr('Vidéo'), filmDue ? tr('{0} crédit{1}', [filmDue, plural(filmDue)]) : tr('Gratuit')], [tr('Durée'), lines.length ? tr('environ {0} secondes', [Math.round(fit.seconds)]) : choices.length === 'auto' ? tr('Auto') : tr('{0} s', [choices.length])]] : []),
                ] as [string, string][]).map(([name, value]) => <div key={name} className="flex justify-between gap-3"><dt className="text-as-muted">{name}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
              </dl>
              {(error || (asked && blockers.length > 0)) && <p role="alert" className="mb-2 text-sm font-medium text-rose-700">{error ?? blockers[0].text}</p>}
              {short && (
                <p role="alert" className="mb-2 text-sm text-rose-700">{tr('Il vous faut {0} crédit{1} pour cette action, il vous en reste {2}.', [short.required, plural(short.required), short.available])}{' '}
                  <a href={account.paying ? '/app/billing?topup=1' : '/app/billing?upgrade=1'} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">{tr('Obtenir des crédits →')}</a>
                  <span className="block text-xs text-as-muted">{tr('S’ouvre dans un autre onglet : vos photos restent ici.')}</span></p>
              )}
              <div className="flex items-center justify-between gap-3 lg:block">
                <p className="text-sm font-semibold tabular-nums lg:mb-3" aria-live="polite">{progress ?? (total ? tr('Total : {0} crédit{1}', [total, plural(total)]) : tr('Gratuit'))}</p>
                {!film && !waiting.count && lines.length > 0
                  ? <button type="button" onClick={() => void savePhotos()} disabled={!!zip || busy} className={cn(PRIMARY, 'shrink-0 lg:w-full')}>{zip ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{zip ? `${zip.done}/${zip.total}` : tr('Tout télécharger')}</button>
                  : <button type="button" onClick={() => void run()} disabled={busy || preparing} className={cn(PRIMARY, 'shrink-0 lg:w-full')}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : film ? <Clapperboard className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}{busy ? tr('En cours…') : !film ? tr('Créer les photos') : waiting.cost ? tr('Tout créer') : free ? tr('Refaire la vidéo') : tr('Créer la vidéo')}</button>}
              </div>
              {!busy && !error && !asked && blockers.length > 0 && <p className="mt-2 text-xs text-as-muted max-lg:hidden">{tr('Il reste à faire : {0}', [blockers[0].text])}</p>}
              <p className="mt-2 text-xs text-as-muted max-lg:hidden">{tr('En cas d’échec, vos crédits vous sont rendus automatiquement.')}</p>
            </div>
            {preview && <div className="mt-4 max-lg:hidden">
            <div className="relative mx-auto max-h-[46vh] overflow-hidden rounded-2xl bg-as-ink" style={{ aspectRatio: `${frame.width} / ${frame.height}` }}>
              {shownPhoto && (
                // eslint-disable-next-line @next/next/no-img-element -- a sketch of the frame, its own proportions kept
                <img src={shownPhoto.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-as-ink/75 to-transparent" />
              <div className={cn('absolute text-as-cream', format === 'vertical' ? 'left-[6%] right-[15%] top-[61%]' : 'inset-x-[5%] top-[72%]')}>
                {index === 0 && hasVehicle && <p className="font-display text-2xl font-extrabold uppercase leading-none">{vehicle.model}</p>}
                {choices.captions && said && <p className="mt-1.5 font-display text-sm font-bold leading-tight">{said}</p>}
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-as-muted">{tr('Aperçu de la mise en page')}</p>
            </div>}
          </aside>
        </div>
      </div>
      {showVerify && <VerifyEmailModal onClose={() => setShowVerify(false)} />}
    </div>
  )
}
