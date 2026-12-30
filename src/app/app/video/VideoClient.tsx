'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowDownUp, ArrowLeft, ChevronDown, ChevronUp, Clapperboard, Download, ImageIcon, Loader2, PenLine, X } from 'lucide-react'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { trKey } from '@/i18n/tr-core'
import { useTr } from '@/i18n/tr'
import { slugForFile } from '@/lib/bulk-download'
import { announceCredits } from '@/lib/credits-events'
import { downloadRender } from '@/lib/download-file'
import {
  DEFAULT_CAMERA, estimate, isTooLong, MAX_DETAILS, MAX_LINE_CHARS, MAX_PHOTOS, MAX_SECONDS, MAX_SENTENCE_CHARS, MIN_PHOTOS, splitSentences, type CameraStyle, type VideoFormat,
} from '@/lib/presentation-video/plan'
import { MAX_CORRECTIONS } from '@/lib/presentation-video/correction'
import { insertAt, proposeOrder, VIDEO_VIEWS, viewOf, type ViewKind } from '@/lib/presentation-video/scenario'
import { newRenderId, requestRender } from '@/lib/render-request'
import { cn } from '@/lib/utils'
import { MakeOptions, YearOptions } from '@/components/app/CarFields'
import { MAKES, modelsOf, OTHER } from '@/lib/vehicle-catalog'

export interface SourcePhoto {
  id: string
  url: string
  /** The file to download, when `url` is a smaller copy. */
  full?: string
  /** The view of an outside render, or the step of a picture of the inside; null when unknown. */
  view: string | null
  kind: ViewKind
  /** The decor of an outside render, one per video; null for the inside, which has none to keep. */
  decor: string | null
}

export interface Props {
  userId: string
  photos: SourcePhoto[]
  initialSelection: string[]
  costs: { video: number; text: number }
  enabled: boolean
  textEnabled: boolean
  /** The dealer's logo is set: the video ends on it, which takes two seconds. */
  hasLogo: boolean
  /** Null: unlimited. */
  initialCredits: number | null
  /** The car of the stock this video is of: its pictures only, its details filled in. */
  vehicle?: { id: string; title: string; make: string; model: string; year: number; engine: string; mileage: string; highlights: string } | null
  /** A finished video opened again to correct it, free (correction.ts). */
  correction?: { state: Correction; lines: Line[]; decor: string | null; format: VideoFormat; withText: boolean; music: boolean; voice: boolean; camera: CameraStyle; car: Partial<Car> } | null
}

/** The video being corrected: asked for again with pictures of the first one, it costs nothing. */
export interface Correction { videoId: string; photoIds: string[]; textPaid: boolean; left: number }

const FORMATS: { id: VideoFormat; label: string; use: string; shape: string }[] = [
  { id: 'vertical', label: trKey('Vertical'), use: 'Reel, TikTok, Story', shape: 'h-9 w-5' },
  { id: 'square', label: trKey('Carré'), use: 'Instagram, Facebook', shape: 'h-7 w-7' },
  { id: 'landscape', label: trKey('Paysage'), use: 'YouTube, Facebook', shape: 'h-5 w-9' },
]

// How the camera moves over each picture (plan.ts, CAMERA_STYLES), in the order of how much.
const CAMERAS: { id: CameraStyle; label: string; use: string }[] = [
  { id: 'calme', label: trKey('Calme'), use: trKey('La voiture entière, un léger mouvement') },
  { id: 'travelling', label: trKey('Travelling'), use: trKey('La caméra avance, la voiture reste entière') },
  { id: 'serre', label: trKey('Rapproché'), use: trKey('Jusqu’aux détails, comme une publicité') },
]

export interface Car { make: string; model: string; otherMake: string; otherModel: string; year: string; engine: string; mileage: string; highlights: string; fuel: string; gearbox: string }
export const NO_CAR: Car = { make: '', model: '', otherMake: '', otherModel: '', year: '', engine: '', mileage: '', highlights: '', fuel: '', gearbox: '' }

/** One picture of the scenario, with the sentence said while it is on screen. */
export interface Line { photoId: string; view: string | null; kind: ViewKind; text: string }

/** The work in progress, kept for the tab: buying credits leaves the page. */
const DRAFT_KEY = 'virtuauto-video-draft'
interface Draft { userId: string; version: 2; decor: string | null; lines: Line[]; format: VideoFormat; withText: boolean; car: Car; music: boolean; voice: boolean; camera?: CameraStyle }
/** The draft of the first form: the pictures and one text for the whole video. */
interface FirstDraft { userId: string; selected: string[]; format: VideoFormat; withText: boolean; car: Partial<Car>; text: string; music?: boolean; voice?: boolean }

type Result = { photoId?: string; enhancedUrl?: string; error?: string }

export const CARD = 'rounded-2xl border border-as-line bg-white p-5 shadow-sm'
export const FIELD = 'h-11 w-full rounded-xl border border-as-line bg-as-cream px-3 text-base sm:text-sm text-as-ink focus:border-accent-400 focus:bg-white focus:outline-none disabled:opacity-50'
export const PRIMARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-as-action px-5 py-2.5 text-sm font-semibold text-as-ink transition-colors hover:bg-as-action-hover disabled:cursor-not-allowed disabled:opacity-60'
export const ICON_BUTTON = 'inline-flex h-11 w-11 items-center justify-center rounded-xl border border-as-line text-as-ink hover:bg-as-cream disabled:cursor-not-allowed disabled:opacity-35'

/** A car's make and model as the form's lists hold them, or typed under « Autre ». */
export function toForm(car: { make?: string; model?: string; year?: number | string; engine?: string; mileage?: string; highlights?: string; fuel?: string; gearbox?: string }): Car {
  const make = car.make ?? ''
  const model = car.model ?? ''
  const rest = { year: car.year ? String(car.year) : '', engine: car.engine ?? '', mileage: car.mileage ?? '', highlights: car.highlights ?? '', fuel: car.fuel ?? '', gearbox: car.gearbox ?? '' }
  if (!make) return { ...NO_CAR, ...rest }
  if (!MAKES.includes(make)) return { ...NO_CAR, ...rest, make: OTHER, otherMake: make, otherModel: model }
  const listed = modelsOf(make).some(m => m.name === model)
  return { ...NO_CAR, ...rest, make, ...(listed ? { model } : { model: OTHER, otherModel: model }) }
}

/** A text shared out over the pictures in order, a sentence or two each, as the first form had it. */
function shareOut(text: string, count: number): string[] {
  const sentences = splitSentences(text)
  return Array.from({ length: count }, (_, i) => sentences.slice(Math.floor((i * sentences.length) / count), Math.floor(((i + 1) * sentences.length) / count)).join(' '))
}

export function Thumb({ url, className }: { url: string; className?: string }) {
  return (
    <span className={cn('relative block overflow-hidden bg-as-cream', className)}>
      {url.startsWith('data:')
        // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
        ? <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        : <Image src={url} alt="" fill sizes="(min-width: 1280px) 200px, (min-width: 640px) 30vw, 45vw" className="object-cover" />}
    </span>
  )
}

export default function VideoClient({ userId, photos, initialSelection, costs, enabled, textEnabled, hasLogo, initialCredits, vehicle: stockCar = null, correction: reopened = null }: Props) {
  const tr = useTr()
  const photoOf = (id: string) => photos.find(p => p.id === id)
  // One decor for the outside of the car: it is seen from another angle, never moved to another place.
  const decors = useMemo(() => [...new Set(photos.flatMap(p => (p.decor ? [p.decor] : [])))], [photos])
  const firstDecor = initialSelection.map(id => photoOf(id)?.decor).find(Boolean) ?? decors[0] ?? null
  const linesOf = (ids: readonly string[], decor: string | null): Line[] => proposeOrder(ids.flatMap(id => {
    const p = photoOf(id)
    return p && (p.kind === 'interior' || p.decor === decor) ? [{ photoId: p.id, view: p.view, kind: p.kind, text: '' }] : []
  })).slice(0, MAX_PHOTOS)

  const [decor, setDecor] = useState<string | null>(reopened ? reopened.decor : firstDecor)
  const [lines, setLines] = useState<Line[]>(() => reopened?.lines ?? linesOf(initialSelection, firstDecor))
  const [leftOut, setLeftOut] = useState(() => initialSelection.some(id => { const p = photoOf(id); return p?.kind === 'exterior' && p.decor !== firstDecor }))
  const [format, setFormat] = useState<VideoFormat>(reopened?.format ?? 'vertical')
  const [music, setMusic] = useState(reopened?.music ?? true)
  const [camera, setCamera] = useState<CameraStyle>(reopened?.camera ?? DEFAULT_CAMERA)
  const [withText, setWithText] = useState(reopened ? reopened.withText : !!stockCar && textEnabled)
  const [voice, setVoice] = useState(reopened?.voice ?? true)
  const [car, setCar] = useState<Car>(() => (stockCar ? toForm(stockCar) : reopened ? toForm(reopened.car) : NO_CAR))
  const [writing, setWriting] = useState(false)
  const [textError, setTextError] = useState<string | null>(null)
  const [unknownModel, setUnknownModel] = useState(false)

  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState<{ available: number; required: number } | null>(null)
  const [credits, setCredits] = useState(initialCredits)
  const [video, setVideo] = useState<{ id: string; url: string } | null>(null)
  const [correction, setCorrection] = useState<Correction | null>(reopened?.state ?? null)
  const [showVerify, setShowVerify] = useState(false)
  const resultRef = useRef<HTMLElement>(null)
  const playerRef = useRef<HTMLVideoElement>(null)
  // A video whose answer was lost keeps its name: asked for again, it is found, not paid twice.
  const lost = useRef<{ id: string; settings: string } | null>(null)

  // With its sound when the browser allows it. A phone that refuses plays it silent, the sound a tap
  // away on the player, rather than not at all.
  useEffect(() => {
    const player = playerRef.current
    if (!video || !player) return
    player.play().catch((err: unknown) => {
      if ((err as { name?: string })?.name !== 'NotAllowedError') return
      player.muted = true
      player.play().catch(() => { /* the controls are there */ })
    })
  }, [video])

  // Read after the first render, which has to match the server's. A draft of the first form (one
  // text for the whole video) opens too: its sentences are shared out over its pictures.
  const draftKey = stockCar ? `${DRAFT_KEY}-${stockCar.id}` : DRAFT_KEY
  const [draftRead, setDraftRead] = useState(false)
  useEffect(() => {
    // A video opened again to correct it speaks for itself, and leaves the work in progress alone.
    if (reopened) return
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as Draft | FirstDraft | null
      if (draft?.userId === userId) {
        let kept: Line[]
        let keptDecor: string | null
        if ('version' in draft && draft.version === 2) {
          keptDecor = draft.decor && decors.includes(draft.decor) ? draft.decor : firstDecor
          kept = draft.lines.flatMap(l => {
            const p = photoOf(l.photoId)
            return p && (p.kind === 'interior' || p.decor === keptDecor) ? [{ ...l, kind: p.kind }] : []
          })
        } else {
          const first = draft as FirstDraft
          const known = (first.selected ?? []).filter(id => photoOf(id))
          keptDecor = known.map(id => photoOf(id)?.decor).find(Boolean) ?? firstDecor
          const texts = shareOut(first.text ?? '', known.length)
          kept = known.map((id, i) => ({ photoId: id, view: photoOf(id)!.view, kind: photoOf(id)!.kind, text: texts[i] }))
            .filter(l => l.kind === 'interior' || photoOf(l.photoId)?.decor === keptDecor)
        }
        if (!initialSelection.length && kept.length) { setDecor(keptDecor); setLines(kept.slice(0, MAX_PHOTOS)) }
        else if (initialSelection.length && kept.length) {
          // Back from a payment with the same pictures: their sentences are kept.
          setLines(prev => prev.map(l => ({ ...l, text: kept.find(k => k.photoId === l.photoId)?.text ?? l.text })))
        }
        setFormat(draft.format ?? 'vertical')
        setMusic(draft.music ?? true)
        if ('camera' in draft && CAMERAS.some(c => c.id === draft.camera)) setCamera(draft.camera!)
        setVoice(draft.voice ?? true)
        setWithText(!!draft.withText && textEnabled)
        // The sheet of the car is the truth: what was typed here last time is not.
        if (!stockCar) setCar({ ...NO_CAR, ...draft.car })
      }
    } catch { /* unreadable: a blank form */ }
    setDraftRead(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  useEffect(() => {
    if (!draftRead) return
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ userId, version: 2, decor, lines, format, withText, car, music, voice, camera } satisfies Draft))
    } catch { /* private mode: nothing kept */ }
  }, [draftRead, draftKey, userId, decor, lines, format, withText, car, music, voice, camera])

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

  const sentences = lines.map(l => (withText ? splitSentences(l.text) : []))
  const fit = estimate(sentences, hasLogo)
  const tooLong = withText && isTooLong(sentences, hasLogo)
  const tooWide = sentences.flat().some(s => s.length > MAX_SENTENCE_CHARS)
  // Free while the pictures are those of the first video; another picture makes another video.
  const free = !!correction && correction.left > 0 && lines.length > 0 && lines.every(l => correction.photoIds.includes(l.photoId))
  const cost = free ? (withText && !correction.textPaid ? costs.text : 0) : costs.video + (withText ? costs.text : 0)
  const plural = (n: number) => (n === 1 ? '' : 's')
  const label = (forId: string, content: string) => <label htmlFor={forId} className="mb-1.5 block text-sm font-medium text-as-ink">{content}</label>
  const viewName = (line: Pick<Line, 'view' | 'kind'>) => {
    const view = viewOf(line.view)
    return view && view.kind === line.kind ? tr(view.label) : line.kind === 'interior' ? tr('Intérieur') : tr('Extérieur')
  }

  const chooseDecor = (name: string) => {
    if (name === decor) return
    setDecor(name)
    setLines(prev => prev.filter(l => l.kind === 'interior'))
    setLeftOut(false)
  }
  const toggle = (p: SourcePhoto) => setLines(prev => {
    if (prev.some(l => l.photoId === p.id)) return prev.filter(l => l.photoId !== p.id)
    if (prev.length >= MAX_PHOTOS) return prev
    const line: Line = { photoId: p.id, view: p.view, kind: p.kind, text: '' }
    const at = insertAt(prev, line)
    return [...prev.slice(0, at), line, ...prev.slice(at)]
  })
  const move = (i: number, by: -1 | 1) => setLines(prev => {
    const next = [...prev]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    return next
  })
  const change = (i: number, patch: Partial<Line>) => setLines(prev => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const ordered = proposeOrder(lines)
  const inProposedOrder = ordered.every((l, i) => l === lines[i])

  const writeText = async () => {
    setWriting(true)
    setTextError(null)
    setUnknownModel(false)
    try {
      const res = await fetch('/api/presentation-video/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicle, lines: lines.map(l => ({ photoId: l.photoId, view: l.view })), locale: tr.locale }),
      })
      const data = await res.json().catch(() => null) as { error?: string; known?: boolean; lines?: unknown } | null
      if (data?.error === 'email_not_verified') setShowVerify(true)
      else if (!res.ok || !Array.isArray(data?.lines)) setTextError(tr(data?.error ?? 'Le texte n’a pas pu être généré. Réessayez, ou écrivez le vôtre.'))
      else {
        const written = data.lines as unknown[]
        setLines(prev => prev.map((l, i) => ({ ...l, text: typeof written[i] === 'string' ? written[i] as string : '' })))
        setUnknownModel(data.known === false)
      }
    } catch {
      setTextError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setWriting(false)
    }
  }

  // Said before asking the server; the button stays clickable, so a click always gets an answer.
  const blocker = lines.length < MIN_PHOTOS ? tr('Choisissez au moins une photo de la voiture.')
    : withText && sentences.every(s => s.length === 0) ? tr('Écrivez le texte de la vidéo, ou retirez cette option.')
      : withText && tooWide ? tr('Une phrase est trop longue pour l’écran d’un téléphone. Raccourcissez-la.')
        : tooLong ? tr('Ce texte dure plus de 35 secondes. Raccourcissez-le.')
          : null

  const create = async () => {
    if (creating) return
    setError(blocker)
    setMissing(null)
    if (blocker) return
    if (credits !== null && credits < cost) { setMissing({ available: credits, required: cost }); return }

    setCreating(true)
    const request = {
      lines: lines.map(l => ({ photoId: l.photoId, view: l.view, text: withText ? l.text.trim() : '' })),
      format,
      music,
      camera,
      voice: withText && voice,
      vehicle: withText && hasVehicle ? vehicle : undefined,
      vehicleId: stockCar?.id,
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
      if (answer.kind === 'lost') {
        setError(tr('La connexion a été coupée. Si votre vidéo a abouti, elle est dans « Mes rendus » ; sinon, relancez : elle ne sera pas payée deux fois.'))
        return
      }
      const data = (answer.kind === 'response' ? answer.data : null) as { error?: string; message?: string; available?: number; required?: number; results?: Result[]; correctionsLeft?: number } | null
      if (data?.error === 'insufficient_credits') {
        setMissing({ available: data.available ?? 0, required: data.required ?? cost })
        return
      }
      if (data?.error === 'email_not_verified') { setShowVerify(true); return }
      const result = answer.kind === 'recovered' ? answer.result : data?.results?.[0]
      if (!result?.enhancedUrl || !result.photoId) {
        setError(tr(result?.error ?? data?.error ?? 'La vidéo n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.'))
        return
      }
      setVideo({ id: result.photoId, url: result.enhancedUrl })
      setCorrection({
        videoId: result.photoId,
        photoIds: free ? correction.photoIds : lines.map(l => l.photoId),
        textPaid: withText || (free && correction.textPaid),
        left: data?.correctionsLeft ?? (free ? correction.left - 1 : MAX_CORRECTIONS),
      })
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
    const name = withText && hasVehicle ? slugForFile(`${vehicle.make} ${vehicle.model} ${vehicle.year}`) : 'presentation'
    void downloadRender({ id: video.id, url: video.url, filename: `virtuauto-video-${name}.mp4` }).catch(() => setError(tr('Le téléchargement a échoué. Réessayez.')))
  }

  const editorHref = stockCar ? `/app/create?vehicle=${stockCar.id}&goal=photos` : '/app/create?goal=photos'
  if (photos.length === 0 || !enabled) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-24 text-center">
        <Clapperboard className="mb-5 h-8 w-8 text-as-amber" strokeWidth={1.5} />
        <h1 className="mb-2 font-display text-xl font-bold text-as-ink">{tr('Vidéo de présentation')}</h1>
        <p className="mb-6 text-sm text-as-muted">
          {enabled ? tr('La vidéo se fait à partir de vos rendus. Commencez par photographier la voiture sous plusieurs angles et choisir son fond.') : tr('La création de vidéos est momentanément indisponible.')}
        </p>
        {enabled && <Link href={`/app/create${stockCar ? `?vehicle=${stockCar.id}` : ''}`} className={PRIMARY}>{tr('Ajouter des photos')}</Link>}
        {enabled && <Link href={editorHref} className="mt-2 min-h-11 content-center text-sm font-medium text-as-amber hover:text-as-ink">{tr('Créer mes rendus')}</Link>}
      </div>
    )
  }

  const outside = photos.filter(p => p.kind === 'exterior' && p.decor === decor)
  const inside = photos.filter(p => p.kind === 'interior')
  const tile = (p: SourcePhoto) => {
    const position = lines.findIndex(l => l.photoId === p.id) + 1
    const name = viewName({ view: p.view, kind: p.kind })
    const full = !position && lines.length >= MAX_PHOTOS
    return (
      <li key={p.id}>
        <button
          type="button"
          onClick={() => toggle(p)}
          disabled={creating || full}
          aria-pressed={!!position}
          aria-label={p.decor ? `${name}, ${tr(p.decor)}` : name}
          className={cn('relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-as-cream transition-all disabled:cursor-not-allowed', position ? 'border-as-action' : 'border-transparent hover:border-as-line', full && 'opacity-40')}
        >
          <Thumb url={p.url} className="absolute inset-0" />
          {(p.view || p.kind === 'interior') && <span className="absolute bottom-1.5 left-1.5 rounded bg-as-ink/80 px-1.5 py-0.5 text-[11px] font-medium text-as-cream">{name}</span>}
          <span className={cn('absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums', position ? 'border-as-action bg-as-action text-as-ink' : 'border-white bg-as-ink/30')}>{position || ''}</span>
        </button>
      </li>
    )
  }

  return (
    <div className="min-h-screen bg-as-cream pb-24 text-as-ink lg:pb-12">
      <div className="max-w-[1200px] px-4 py-8 sm:px-6 lg:px-10">
        {stockCar && <Link href={`/app/vehicles/${stockCar.id}`} className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-as-amber hover:text-as-ink"><ArrowLeft className="h-4 w-4" />{stockCar.title}</Link>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] font-bold leading-[1.1]">{tr('Vidéo de présentation')}</h1>
          {!reopened && <Link href={`/app/create${stockCar ? `?vehicle=${stockCar.id}` : lines.length ? `?photos=${lines.map(l => l.photoId).join(',')}` : ''}`} className={PRIMARY}><Clapperboard className="h-4 w-4" />{tr('Essayer le montage plein écran')}</Link>}
        </div>
        <p className="mt-2 max-w-xl text-[15px] text-as-muted">{tr('Un reportage sur la voiture : chaque image passe avec sa phrase, dite par une voix pendant qu’elle est à l’écran. De 20 à 35 secondes, prête à publier.')}</p>

        {video && (
          <section ref={resultRef} aria-label={tr('Votre vidéo')} className={cn(CARD, 'mt-6 scroll-mt-4')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">{tr('Votre vidéo est prête')}</h2>
              <button onClick={download} className={PRIMARY}><Download className="h-4 w-4" />{tr('Télécharger la vidéo')}</button>
            </div>
            <video ref={playerRef} key={video.id} src={video.url} controls loop playsInline className="mx-auto mt-4 max-h-[70vh] max-w-full rounded-img bg-as-ink" />
            <p className="mt-3 text-center text-sm text-as-muted">{stockCar ? tr('Elle est enregistrée sur la fiche de la voiture.') : tr('Elle est aussi enregistrée dans « Mes rendus ». Téléchargez-la dans les 30 jours pour la garder.')}</p>
            {correction && correction.left > 0 && <p className="mt-1 text-center text-sm font-medium">{tr('Une phrase à changer ? Corrigez ci-dessous et refaites-la gratuitement : {0} correction{1} possible{1}.', [correction.left, plural(correction.left)])}</p>}
          </section>
        )}

        {/* On a phone one column, in the order of the work: pictures, text, scenario, format. */}
        <div className="mt-6 flex flex-col gap-5 lg:grid lg:grid-cols-[1fr_400px] lg:items-start">
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
            <section className={cn(CARD, 'order-1')}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">{tr('1. Les images')}</h2>
                <span className="text-sm tabular-nums text-as-muted" aria-live="polite">{tr('{0} sur {1}', [lines.length, MAX_PHOTOS])}</span>
              </div>
              <p className="mb-4 mt-1 text-sm text-as-muted">{tr('Jusqu’à 10 images de la même voiture : l’extérieur dans un seul décor, et l’intérieur. Chacune prend sa place dans le scénario.')}</p>
              {decors.length > 1 && (
                <div className="mb-4">
                  <p id="video-decor" className="mb-2 text-sm font-medium">{tr('Décor de l’extérieur')}</p>
                  <div role="group" aria-labelledby="video-decor" className="flex flex-wrap gap-2">
                    {decors.map(name => (
                      <button key={name} type="button" onClick={() => chooseDecor(name)} disabled={creating} aria-pressed={decor === name} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-60', decor === name ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>
                        {tr(name)} <span className="tabular-nums opacity-70">{photos.filter(p => p.decor === name).length}</span>
                      </button>
                    ))}
                  </div>
                  {leftOut && <p role="status" className="mt-2 text-sm text-as-muted">{tr('L’extérieur garde un seul décor : vos photos prises dans un autre décor n’ont pas été reprises.')}</p>}
                </div>
              )}
              {outside.length > 0 && (
                <>
                  {inside.length > 0 && <h3 className="mb-2 text-sm font-semibold">{tr('Extérieur')}</h3>}
                  <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">{outside.map(tile)}</ul>
                </>
              )}
              {inside.length > 0 && (
                <>
                  <h3 className={cn('mb-2 text-sm font-semibold', outside.length > 0 && 'mt-4')}>{tr('Intérieur')}</h3>
                  <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">{inside.map(tile)}</ul>
                </>
              )}
              <Link href={editorHref} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-amber hover:text-as-ink"><ImageIcon className="h-4 w-4" />{tr('Ajouter d’autres rendus')}</Link>
            </section>

            <section className={cn(CARD, 'order-3')} aria-labelledby="video-scenario">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="video-scenario" className="font-display text-lg font-semibold">{tr('3. Le scénario')}</h2>
                {lines.length > 0 && <span className="text-sm tabular-nums text-as-muted" aria-live="polite">{tr('Durée : environ {0} secondes.', [Math.round(fit.seconds)])}</span>}
              </div>
              <p className="mb-4 mt-1 text-sm text-as-muted">
                {withText ? tr('Une image, une phrase : la voix la dit pendant que l’image est à l’écran. Changez l’ordre, la vue ou la phrase.') : tr('Les images passent dans cet ordre. Changez l’ordre ou la vue de chacune.')}
              </p>
              {lines.length === 0 ? (
                <p className="rounded-xl border border-dashed border-as-line px-4 py-6 text-center text-sm text-as-muted">{tr('Choisissez au moins une photo de la voiture.')}</p>
              ) : (
                <ol className="space-y-3">
                  {lines.map((line, i) => {
                    const photo = photoOf(line.photoId)
                    const views = VIDEO_VIEWS.filter(v => v.kind === line.kind)
                    const long = splitSentences(line.text).some(s => s.length > MAX_SENTENCE_CHARS)
                    return (
                      <li key={line.photoId} className="rounded-xl border border-as-line p-3">
                        {/* The buttons beside the picture, so that the view keeps the whole width: its
                            names (« Cockpit, côté conducteur ») are long on a phone. */}
                        <div className="flex items-center gap-3">
                          <span className="w-5 shrink-0 text-center text-sm font-semibold tabular-nums text-as-muted">{i + 1}</span>
                          {photo && <Thumb url={photo.url} className="h-12 w-16 shrink-0 rounded-md" />}
                          <span className="ml-auto flex gap-1.5">
                            <button type="button" onClick={() => move(i, -1)} disabled={creating || i === 0} aria-label={tr('Monter l’image {0}', [i + 1])} className={ICON_BUTTON}><ChevronUp className="h-5 w-5" /></button>
                            <button type="button" onClick={() => move(i, 1)} disabled={creating || i === lines.length - 1} aria-label={tr('Descendre l’image {0}', [i + 1])} className={ICON_BUTTON}><ChevronDown className="h-5 w-5" /></button>
                            <button type="button" onClick={() => setLines(prev => prev.filter((_, j) => j !== i))} disabled={creating} aria-label={tr('Retirer l’image {0}', [i + 1])} className={ICON_BUTTON}><X className="h-5 w-5" /></button>
                          </span>
                        </div>
                        <select
                          value={views.some(v => v.id === line.view) ? line.view! : ''}
                          disabled={creating}
                          onChange={e => change(i, { view: e.target.value || null })}
                          aria-label={tr('Vue de l’image {0}', [i + 1])}
                          className={cn(FIELD, 'mt-2')}
                        >
                          {!views.some(v => v.id === line.view) && <option value="">{tr('Choisir la vue')}</option>}
                          {views.map(v => <option key={v.id} value={v.id}>{tr(v.label)}</option>)}
                        </select>
                        {withText && (
                          <textarea
                            rows={2}
                            value={line.text}
                            maxLength={MAX_LINE_CHARS}
                            disabled={creating}
                            onChange={e => change(i, { text: e.target.value })}
                            aria-label={tr('Phrase de l’image {0}', [i + 1])}
                            aria-invalid={long}
                            placeholder={tr('La phrase dite sur cette image.')}
                            className={cn(FIELD, 'mt-2 h-auto py-2 leading-snug', long && 'border-rose-400')}
                          />
                        )}
                        {withText && long && <p className="mt-1.5 text-xs font-semibold text-rose-700">{tr('Phrase trop longue : {0} caractères au plus.', [MAX_SENTENCE_CHARS])}</p>}
                      </li>
                    )
                  })}
                </ol>
              )}
              {lines.length > 1 && !inProposedOrder && (
                <button type="button" onClick={() => setLines(ordered)} disabled={creating} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-amber hover:text-as-ink">
                  <ArrowDownUp className="h-4 w-4" />{tr('Remettre dans l’ordre conseillé')}
                </button>
              )}
              {tooLong && <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">{tr('Ce texte dure plus de 35 secondes. Raccourcissez-le.')}</p>}
            </section>
          </div>

          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
            {textEnabled && (
              <section className={cn(CARD, 'order-2')}>
                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <span>
                    <span className="block font-display text-lg font-semibold">{tr('2. Le texte et la voix')}</span>
                    <span className="mt-0.5 block text-sm text-as-muted">{tr('En option, +{0} crédit{1}. Une phrase par image, à l’écran et lue par une voix.', [costs.text, plural(costs.text)])}</span>
                  </span>
                  <input type="checkbox" checked={withText} disabled={creating} onChange={e => setWithText(e.target.checked)} aria-label={tr('Ajouter un texte sur la vidéo')} className="mt-1 h-6 w-6 shrink-0 accent-as-action" />
                </label>

                {withText && (
                  <div className="mt-4 space-y-4 border-t border-as-line pt-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        {label('video-make', tr('Marque'))}
                        <select id="video-make" value={car.make} onChange={e => setCar({ ...car, make: e.target.value, model: '', otherModel: '', year: '' })} className={FIELD}>
                          <MakeOptions />
                        </select>
                        {car.make === OTHER && <input value={car.otherMake} maxLength={40} onChange={e => setCar({ ...car, otherMake: e.target.value })} aria-label={tr('Autre marque')} placeholder={tr('Autre marque')} className={cn(FIELD, 'mt-2')} />}
                      </div>
                      <div>
                        {label(car.make === OTHER ? 'video-other-model' : 'video-model', tr('Modèle'))}
                        {car.make !== OTHER && (
                          <select id="video-model" value={car.model} disabled={!car.make} onChange={e => setCar({ ...car, model: e.target.value, otherModel: '', year: '' })} className={FIELD}>
                            <option value="">{tr('Choisir')}</option>
                            {models.map(m => <option key={m.name}>{m.name}</option>)}
                            <option value={OTHER}>{tr('Autre modèle')}</option>
                          </select>
                        )}
                        {(car.make === OTHER || car.model === OTHER) && <input id="video-other-model" value={car.otherModel} maxLength={40} onChange={e => setCar({ ...car, otherModel: e.target.value })} aria-label={tr('Autre modèle')} placeholder={tr('Autre modèle')} className={cn(FIELD, car.make !== OTHER && 'mt-2')} />}
                      </div>
                      <div>
                        {label('video-year', tr('Année'))}
                        <select id="video-year" value={car.year} disabled={!car.model && car.make !== OTHER} onChange={e => setCar({ ...car, year: e.target.value })} className={FIELD}>
                          <YearOptions make={car.make} model={car.model} />
                        </select>
                      </div>
                      <div className="col-span-2">
                        {label('video-engine', tr('Motorisation'))}
                        <input id="video-engine" value={car.engine} maxLength={MAX_DETAILS.engine} onChange={e => setCar({ ...car, engine: e.target.value })} aria-describedby="video-engine-help" placeholder={tr('1.5 BlueHDi 130')} className={FIELD} />
                        <p id="video-engine-help" className="mt-1.5 text-xs leading-relaxed text-as-muted">{tr('Facultatif, mais sans la motorisation, le texte parle de toute la gamme et non de votre voiture.')}</p>
                      </div>
                      <div className="col-span-2">
                        {label('video-mileage', tr('Kilométrage'))}
                        <input id="video-mileage" value={car.mileage} maxLength={MAX_DETAILS.mileage} onChange={e => setCar({ ...car, mileage: e.target.value })} placeholder={tr('42 000 km')} className={FIELD} />
                      </div>
                      <div className="col-span-2">
                        {label('video-highlights', tr('Points forts de cette voiture'))}
                        <textarea id="video-highlights" rows={2} value={car.highlights} maxLength={MAX_DETAILS.highlights} onChange={e => setCar({ ...car, highlights: e.target.value })} placeholder={tr('Première main, toit ouvrant, carnet à jour')} className={cn(FIELD, 'h-auto py-2.5 leading-snug')} />
                      </div>
                    </div>

                    <button type="button" onClick={() => void writeText()} disabled={!hasVehicle || lines.length === 0 || writing || creating} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-as-ink px-4 text-sm font-semibold hover:bg-as-cream disabled:cursor-not-allowed disabled:border-as-line disabled:text-as-muted">
                      {writing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                      {writing ? tr('Rédaction en cours…') : lines.some(l => l.text.trim()) ? tr('Proposer un autre texte') : tr('Générer le texte')}
                    </button>
                    <p className="text-xs leading-relaxed text-as-muted" aria-live="polite">
                      {textError ? <span role="alert" className="text-rose-700">{textError}</span>
                        : unknownModel ? tr('Ce modèle nous est peu connu : le texte ne donne pas de chiffres. Ajoutez-les si vous les connaissez.')
                          : lines.some(l => l.text.trim()) ? tr('Relisez chaque phrase dans le scénario : les caractéristiques varient selon la version.')
                            : tr('Une phrase par image, écrite d’après les images et la voiture. Vous pouvez aussi écrire les vôtres.')}
                    </p>
                    <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-as-line pt-4">
                      <span>
                        <span className="block text-sm font-semibold">{tr('Voix')}</span>
                        <span className="mt-0.5 block text-sm text-as-muted">{tr('Une voix de reportage dit chaque phrase au-dessus de la musique, dans la langue où elle est écrite.')}</span>
                      </span>
                      <input type="checkbox" checked={voice} disabled={creating} onChange={e => setVoice(e.target.checked)} aria-label={tr('Lire le texte à voix haute')} className="mt-1 h-6 w-6 shrink-0 accent-as-action" />
                    </label>
                  </div>
                )}
              </section>
            )}

            <section className={cn(CARD, 'order-4')}>
              <h2 id="video-format" className="mb-3 font-display text-lg font-semibold">{tr('4. Le format, la caméra et le son')}</h2>
              <div role="radiogroup" aria-labelledby="video-format" className="grid grid-cols-3 gap-2">
                {FORMATS.map(f => (
                  <label key={f.id} className={cn('flex cursor-pointer flex-col items-center rounded-xl border px-1.5 py-3 text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', format === f.id ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')}>
                    <input type="radio" name="format" value={f.id} checked={format === f.id} disabled={creating} onChange={() => setFormat(f.id)} className="sr-only" />
                    <span className="flex h-10 items-center"><span className={cn('rounded-[3px] border-2', f.shape, format === f.id ? 'border-as-ink bg-as-action' : 'border-as-muted')} /></span>
                    <span className="mt-1.5 text-sm font-semibold">{tr(f.label)}</span>
                    <span className="text-[11px] leading-tight text-as-muted">{f.use}</span>
                  </label>
                ))}
              </div>
              <div className="mt-4 border-t border-as-line pt-4">
                <p id="video-camera" className="text-sm font-semibold">{tr('Mouvement de la caméra')}</p>
                <div role="radiogroup" aria-labelledby="video-camera" className="mt-2 grid grid-cols-3 gap-2">
                  {CAMERAS.map(c => (
                    <label key={c.id} className={cn('flex cursor-pointer flex-col items-center rounded-xl border px-1.5 py-3 text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-as-ink', camera === c.id ? 'border-as-action bg-as-cream' : 'border-as-line hover:border-accent-300')}>
                      <input type="radio" name="camera" value={c.id} checked={camera === c.id} disabled={creating} onChange={() => setCamera(c.id)} className="sr-only" />
                      <span className="text-sm font-semibold">{tr(c.label)}</span>
                      <span className="mt-0.5 text-[11px] leading-tight text-as-muted">{tr(c.use)}</span>
                    </label>
                  ))}
                </div>
              </div>
              <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 border-t border-as-line pt-4">
                <span>
                  <span className="block text-sm font-semibold">{tr('Musique')}</span>
                  <span className="mt-0.5 block text-sm text-as-muted">{tr('Comprise dans le prix et libre de droits. Décochez-la pour ajouter la vôtre.')}</span>
                </span>
                <input type="checkbox" checked={music} disabled={creating} onChange={e => setMusic(e.target.checked)} aria-label={tr('Ajouter une musique à la vidéo')} className="mt-1 h-6 w-6 shrink-0 accent-as-action" />
              </label>
              <p className="mt-4 border-t border-as-line pt-4 text-sm text-as-muted">
                {hasLogo ? tr('La vidéo se termine sur votre logo.')
                  : <>{tr('Ajoutez votre logo dans le kit de marque : la vidéo se terminera dessus.')} <Link href="/app/brand-kit" className="font-medium text-as-amber underline underline-offset-2 hover:text-as-ink">{tr('Kit de marque')}</Link></>}
              </p>
            </section>

            <section className={cn(CARD, 'order-5 max-lg:sticky max-lg:bottom-[4.5rem] max-lg:z-10 max-lg:p-3')}>
              {error && <p role="alert" className="mb-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
              {missing && (
                <div role="alert" className="mb-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  <p>{tr('Il vous faut {0} crédit{1} pour cette action, il vous en reste {2}.', [missing.required, plural(missing.required), missing.available])}</p>
                  <Link href="/app/billing?topup=1" className="mt-1 inline-block font-semibold underline underline-offset-2">{tr('Obtenir des crédits →')}</Link>
                </div>
              )}
              <button onClick={() => void create()} disabled={creating} className={cn(PRIMARY, 'w-full text-base')}>
                {creating
                  ? <><Loader2 className="h-4 w-4 animate-spin" />{tr('Création de la vidéo…')}</>
                  : free
                    ? cost === 0 ? tr('Refaire la vidéo corrigée · gratuit') : tr('Refaire la vidéo corrigée · {0} crédit{1}', [cost, plural(cost)])
                    : tr('Créer la vidéo · {0} crédit{1}', [cost, plural(cost)])}
              </button>
              <p className="mt-2 text-center text-xs text-as-muted" aria-live="polite">
                {creating ? tr('Comptez une à deux minutes. Gardez cette page ouverte.')
                  : free ? tr('Avec les mêmes photos. Encore {0} correction{1} gratuite{1}.', [correction.left, plural(correction.left)])
                  : lines.length ? tr('Durée : environ {0} secondes.', [Math.min(MAX_SECONDS, Math.round(fit.seconds))]) : tr('Choisissez au moins une photo de la voiture.')}
              </p>
            </section>
          </div>
        </div>
      </div>
      {showVerify && <VerifyEmailModal onClose={() => setShowVerify(false)} />}
    </div>
  )
}
