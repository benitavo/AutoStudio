'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Clapperboard, Download, ImageIcon, Loader2, PenLine } from 'lucide-react'
import { VerifyEmailModal } from '@/components/app/VerifyEmailModal'
import { trKey } from '@/i18n/tr-core'
import { useTr } from '@/i18n/tr'
import { slugForFile } from '@/lib/bulk-download'
import { announceCredits } from '@/lib/credits-events'
import { downloadRender } from '@/lib/download-file'
import { buildTimeline, MAX_DETAILS, MAX_PHOTOS, MAX_SECONDS, MAX_TEXT_CHARS, MIN_PHOTOS, textScreens, textSeconds, type VideoFormat } from '@/lib/presentation-video/plan'
import { newRenderId, requestRender } from '@/lib/render-request'
import { cn } from '@/lib/utils'
import { MAKES, modelsOf, OTHER, yearsOf } from '@/lib/vehicle-catalog'

export interface SourcePhoto { id: string; url: string; view: string | null; decor: string }

interface Props {
  userId: string
  photos: SourcePhoto[]
  initialSelection: string[]
  costs: { video: number; text: number }
  enabled: boolean
  textEnabled: boolean
  /** Null: unlimited. */
  initialCredits: number | null
}

const FORMATS: { id: VideoFormat; label: string; use: string; shape: string }[] = [
  { id: 'vertical', label: trKey('Vertical'), use: 'Reel, TikTok, Story', shape: 'h-9 w-5' },
  { id: 'square', label: trKey('Carré'), use: 'Instagram, Facebook', shape: 'h-7 w-7' },
  { id: 'landscape', label: trKey('Paysage'), use: 'YouTube, Facebook', shape: 'h-5 w-9' },
]

interface Car { make: string; model: string; otherMake: string; otherModel: string; year: string; engine: string; mileage: string; highlights: string }
const NO_CAR: Car = { make: '', model: '', otherMake: '', otherModel: '', year: '', engine: '', mileage: '', highlights: '' }

/** The work in progress, kept for the tab: buying credits leaves the page. */
const DRAFT_KEY = 'virtuauto-video-draft'
interface Draft { userId: string; selected: string[]; format: VideoFormat; withText: boolean; car: Car; text: string; music?: boolean; voice?: boolean }

type Result = { photoId?: string; enhancedUrl?: string; error?: string }

const CARD = 'rounded-2xl border border-as-line bg-white p-5 shadow-sm'
const FIELD = 'h-11 w-full rounded-xl border border-as-line bg-as-cream px-3 text-base sm:text-sm text-as-ink focus:border-accent-400 focus:bg-white focus:outline-none disabled:opacity-50'
const PRIMARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-as-action px-5 py-2.5 text-sm font-semibold text-as-ink transition-colors hover:bg-as-action-hover disabled:cursor-not-allowed disabled:opacity-60'

export default function VideoClient({ userId, photos, initialSelection, costs, enabled, textEnabled, initialCredits }: Props) {
  const tr = useTr()
  // One decor for the whole video: the car is seen from another angle, never moved to another place.
  const decors = useMemo(() => [...new Set(photos.map(p => p.decor))], [photos])
  const decorOf = (id: string | undefined) => photos.find(p => p.id === id)?.decor
  const [decor, setDecor] = useState(() => decorOf(initialSelection[0]) ?? photos[0]?.decor ?? '')
  const [selected, setSelected] = useState(() => initialSelection.filter(id => decorOf(id) === decorOf(initialSelection[0])).slice(0, MAX_PHOTOS))
  const [leftOut, setLeftOut] = useState(() => initialSelection.some(id => decorOf(id) !== decorOf(initialSelection[0])))
  const [format, setFormat] = useState<VideoFormat>('vertical')
  const [music, setMusic] = useState(true)
  const [withText, setWithText] = useState(false)
  const [voice, setVoice] = useState(true)
  const [car, setCar] = useState<Car>(NO_CAR)
  const [text, setText] = useState('')
  const [writing, setWriting] = useState(false)
  const [textError, setTextError] = useState<string | null>(null)

  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState<{ available: number; required: number } | null>(null)
  const [credits, setCredits] = useState(initialCredits)
  const [video, setVideo] = useState<{ id: string; url: string } | null>(null)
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

  // Read after the first render, which has to match the server's.
  const [draftRead, setDraftRead] = useState(false)
  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
      if (draft?.userId === userId) {
        const kept = draft.selected.filter(id => decorOf(id) && decorOf(id) === decorOf(draft.selected[0]))
        if (!initialSelection.length && kept.length) { setDecor(decorOf(kept[0])!); setSelected(kept) }
        setFormat(draft.format)
        setMusic(draft.music ?? true)
        setVoice(draft.voice ?? true)
        setWithText(draft.withText && textEnabled)
        setCar({ ...NO_CAR, ...draft.car })
        setText(draft.text)
      }
    } catch { /* unreadable: a blank form */ }
    setDraftRead(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  useEffect(() => {
    if (!draftRead) return
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ userId, selected, format, withText, car, text, music, voice } satisfies Draft))
    } catch { /* private mode: nothing kept */ }
  }, [draftRead, userId, selected, format, withText, car, text, music, voice])

  const models = useMemo(() => modelsOf(car.make), [car.make])
  const years = useMemo(() => yearsOf(car.make, car.model), [car.make, car.model])
  const vehicle = {
    make: (car.make === OTHER ? car.otherMake : car.make).trim(),
    model: (car.make === OTHER || car.model === OTHER ? car.otherModel : car.model).trim(),
    year: Number(car.year),
    engine: car.engine.trim(),
    mileage: car.mileage.trim(),
    highlights: car.highlights.trim(),
  }
  const hasVehicle = !!(vehicle.make && vehicle.model && vehicle.year)

  const seconds = textSeconds(text)
  const tooLong = seconds > MAX_SECONDS
  const cost = costs.video + (withText ? costs.text : 0)
  const plural = (n: number) => (n === 1 ? '' : 's')
  // With a voice, an estimate: the recording decides.
  const length = selected.length >= MIN_PHOTOS ? Math.round(buildTimeline(selected.length, withText ? text : '').seconds) : null

  const chooseDecor = (name: string) => {
    if (name === decor) return
    setDecor(name)
    setSelected([])
    setLeftOut(false)
  }
  const toggle = (id: string) => setSelected(prev => prev.includes(id) ? prev.filter(p => p !== id) : prev.length < MAX_PHOTOS ? [...prev, id] : prev)

  const writeText = async () => {
    setWriting(true)
    setTextError(null)
    try {
      const res = await fetch('/api/presentation-video/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicle, locale: tr.locale }),
      })
      const data = await res.json().catch(() => null)
      if (data?.error === 'email_not_verified') setShowVerify(true)
      else if (!res.ok || !data?.text) setTextError(tr(data?.error ?? 'Le texte n’a pas pu être généré. Réessayez, ou écrivez le vôtre.'))
      else setText(data.text)
    } catch {
      setTextError(tr('Connexion au serveur impossible. Réessayez.'))
    } finally {
      setWriting(false)
    }
  }

  // Said before asking the server; the button stays clickable, so a click always gets an answer.
  const blocker = selected.length < MIN_PHOTOS ? tr('Choisissez au moins une photo de la voiture.')
    : withText && !text.trim() ? tr('Écrivez le texte de la vidéo, ou retirez cette option.')
      : withText && tooLong ? tr('Ce texte dure plus de 25 secondes. Raccourcissez-le.')
        : null

  const create = async () => {
    if (creating) return
    setError(blocker)
    setMissing(null)
    if (blocker) return
    if (credits !== null && credits < cost) { setMissing({ available: credits, required: cost }); return }

    setCreating(true)
    const request = { photoIds: selected, format, music, ...(withText ? { text: text.trim(), voice, vehicle: hasVehicle ? vehicle : undefined } : {}) }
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
      const data = (answer.kind === 'response' ? answer.data : null) as { error?: string; message?: string; available?: number; required?: number; results?: Result[] } | null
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

  if (photos.length === 0 || !enabled) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-24 text-center">
        <Clapperboard className="mb-5 h-8 w-8 text-as-amber" strokeWidth={1.5} />
        <h1 className="mb-2 font-display text-xl font-bold text-as-ink">{tr('Vidéo de présentation')}</h1>
        <p className="mb-6 text-sm text-as-muted">
          {enabled ? tr('La vidéo se fait à partir de vos rendus. Commencez par photographier la voiture sous plusieurs angles et choisir son fond.') : tr('La création de vidéos est momentanément indisponible.')}
        </p>
        {enabled && <Link href="/app/editor" className={PRIMARY}>{tr('Créer mes rendus')}</Link>}
      </div>
    )
  }

  const label = (forId: string, content: string) => <label htmlFor={forId} className="mb-1.5 block text-sm font-medium text-as-ink">{content}</label>

  return (
    <div className="min-h-screen bg-as-cream pb-24 text-as-ink lg:pb-12">
      <div className="max-w-[1200px] px-4 py-8 sm:px-6 lg:px-10">
        <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] font-bold leading-[1.1]">{tr('Vidéo de présentation')}</h1>
        <p className="mt-2 max-w-xl text-[15px] text-as-muted">{tr('Un travelling lent sur la voiture, qui passe d’un angle à l’autre en fondu, dans un seul décor. De 15 à 25 secondes, prête à publier.')}</p>

        {video && (
          <section ref={resultRef} aria-label={tr('Votre vidéo')} className={cn(CARD, 'mt-6 scroll-mt-4')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">{tr('Votre vidéo est prête')}</h2>
              <button onClick={download} className={PRIMARY}><Download className="h-4 w-4" />{tr('Télécharger la vidéo')}</button>
            </div>
            <video ref={playerRef} key={video.id} src={video.url} controls loop playsInline className="mx-auto mt-4 max-h-[70vh] max-w-full rounded-img bg-as-ink" />
            <p className="mt-3 text-center text-sm text-as-muted">{tr('Elle est aussi enregistrée dans « Mes rendus ». Téléchargez-la dans les 30 jours pour la garder.')}</p>
          </section>
        )}

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_400px]">
          <section className={CARD}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">{tr('1. Les photos')}</h2>
              <span className="text-sm tabular-nums text-as-muted" aria-live="polite">{tr('{0} sur {1}', [selected.length, MAX_PHOTOS])}</span>
            </div>
            <p className="mb-4 mt-1 text-sm text-as-muted">{tr('Jusqu’à 7 angles de la même voiture, dans l’ordre où ils passeront à l’écran. Avec une seule photo, la caméra la parcourt lentement.')}</p>
            {decors.length > 1 && (
              <div className="mb-4">
                <p id="video-decor" className="mb-2 text-sm font-medium">{tr('Décor de la vidéo')}</p>
                <div role="group" aria-labelledby="video-decor" className="flex flex-wrap gap-2">
                  {decors.map(name => (
                    <button key={name} type="button" onClick={() => chooseDecor(name)} disabled={creating} aria-pressed={decor === name} className={cn('min-h-11 rounded-full border px-4 text-sm font-medium transition-colors disabled:opacity-60', decor === name ? 'border-as-ink bg-as-ink text-as-cream' : 'border-as-line hover:border-accent-300')}>
                      {tr(name)} <span className="tabular-nums opacity-70">{photos.filter(p => p.decor === name).length}</span>
                    </button>
                  ))}
                </div>
                {leftOut && <p role="status" className="mt-2 text-sm text-as-muted">{tr('La vidéo garde un seul décor : vos photos prises dans un autre décor n’ont pas été reprises.')}</p>}
              </div>
            )}
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {photos.map((p, i) => {
                if (p.decor !== decor) return null
                const position = selected.indexOf(p.id) + 1
                const name = p.view ? tr(p.view) : tr('Rendu {0}', [photos.length - i])
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => toggle(p.id)}
                      disabled={creating || (!position && selected.length >= MAX_PHOTOS)}
                      aria-pressed={!!position}
                      aria-label={`${name}, ${tr(p.decor)}`}
                      className={cn('relative block aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-as-cream transition-all disabled:cursor-not-allowed', position ? 'border-as-action' : 'border-transparent hover:border-as-line', !position && selected.length >= MAX_PHOTOS && 'opacity-40')}
                    >
                      {p.url.startsWith('data:')
                        // eslint-disable-next-line @next/next/no-img-element -- next/image does not take data: URIs
                        ? <img src={p.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        : <Image src={p.url} alt="" fill sizes="(min-width: 1280px) 200px, (min-width: 640px) 30vw, 45vw" className="object-cover" />}
                      {p.view && <span className="absolute bottom-1.5 left-1.5 rounded bg-as-ink/80 px-1.5 py-0.5 text-[11px] font-medium text-as-cream">{name}</span>}
                      <span className={cn('absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums', position ? 'border-as-action bg-as-action text-as-ink' : 'border-white bg-as-ink/30')}>{position || ''}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <Link href="/app/editor" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-as-amber hover:text-as-ink"><ImageIcon className="h-4 w-4" />{tr('Ajouter d’autres rendus')}</Link>
          </section>

          <div className="flex min-w-0 flex-col gap-5">
            <section className={CARD}>
              <h2 id="video-format" className="mb-3 font-display text-lg font-semibold">{tr('2. Le format et le son')}</h2>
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
              <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 border-t border-as-line pt-4">
                <span>
                  <span className="block text-sm font-semibold">{tr('Musique')}</span>
                  <span className="mt-0.5 block text-sm text-as-muted">{tr('Comprise dans le prix et libre de droits. Décochez-la pour ajouter la vôtre.')}</span>
                </span>
                <input type="checkbox" checked={music} disabled={creating} onChange={e => setMusic(e.target.checked)} aria-label={tr('Ajouter une musique à la vidéo')} className="mt-1 h-6 w-6 shrink-0 accent-as-action" />
              </label>
            </section>

            {textEnabled && (
              <section className={CARD}>
                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <span>
                    <span className="block font-display text-lg font-semibold">{tr('3. Le texte sur la vidéo')}</span>
                    <span className="mt-0.5 block text-sm text-as-muted">{tr('En option, +{0} crédit{1}. Les caractéristiques du véhicule s’affichent à l’écran, lues par une voix.', [costs.text, plural(costs.text)])}</span>
                  </span>
                  <input type="checkbox" checked={withText} disabled={creating} onChange={e => setWithText(e.target.checked)} aria-label={tr('Ajouter un texte sur la vidéo')} className="mt-1 h-6 w-6 shrink-0 accent-as-action" />
                </label>

                {withText && (
                  <div className="mt-4 space-y-4 border-t border-as-line pt-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        {label('video-make', tr('Marque'))}
                        <select id="video-make" value={car.make} onChange={e => setCar({ ...car, make: e.target.value, model: '', otherMake: '', otherModel: '', year: '', engine: '' })} className={FIELD}>
                          <option value="">{tr('Choisir')}</option>
                          {MAKES.map(m => <option key={m}>{m}</option>)}
                          <option value={OTHER}>{tr('Autre marque')}</option>
                        </select>
                        {car.make === OTHER && <input value={car.otherMake} maxLength={40} onChange={e => setCar({ ...car, otherMake: e.target.value })} aria-label={tr('Autre marque')} placeholder={tr('Autre marque')} className={cn(FIELD, 'mt-2')} />}
                      </div>
                      <div>
                        {label(car.make === OTHER ? 'video-other-model' : 'video-model', tr('Modèle'))}
                        {car.make !== OTHER && (
                          <select id="video-model" value={car.model} disabled={!car.make} onChange={e => setCar({ ...car, model: e.target.value, otherModel: '', year: '', engine: '' })} className={FIELD}>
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
                          <option value="">{tr('Choisir')}</option>
                          {years.map(y => <option key={y}>{y}</option>)}
                        </select>
                      </div>
                      <div>
                        {label('video-engine', tr('Motorisation'))}
                        <input id="video-engine" value={car.engine} maxLength={MAX_DETAILS.engine} onChange={e => setCar({ ...car, engine: e.target.value })} placeholder="1.5 BlueHDi 130" className={FIELD} />
                      </div>
                      <div>
                        {label('video-mileage', tr('Kilométrage'))}
                        <input id="video-mileage" value={car.mileage} maxLength={MAX_DETAILS.mileage} onChange={e => setCar({ ...car, mileage: e.target.value })} placeholder={tr('42 000 km')} className={FIELD} />
                      </div>
                      <div className="col-span-2">
                        {label('video-highlights', tr('Points forts de cette voiture'))}
                        <input id="video-highlights" value={car.highlights} maxLength={MAX_DETAILS.highlights} onChange={e => setCar({ ...car, highlights: e.target.value })} placeholder={tr('Première main, toit ouvrant, carnet à jour')} aria-describedby="video-details-help" className={FIELD} />
                        <p id="video-details-help" className="mt-1.5 text-xs leading-relaxed text-as-muted">{tr('Facultatif, mais sans la motorisation, le texte parle de toute la gamme et non de votre voiture.')}</p>
                      </div>
                    </div>

                    <button type="button" onClick={() => void writeText()} disabled={!hasVehicle || writing || creating} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-as-ink px-4 text-sm font-semibold hover:bg-as-cream disabled:cursor-not-allowed disabled:border-as-line disabled:text-as-muted">
                      {writing ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                      {writing ? tr('Rédaction en cours…') : text ? tr('Proposer un autre texte') : tr('Générer le texte')}
                    </button>
                    {textError && <p role="alert" className="text-sm text-rose-700">{textError}</p>}

                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        {label('video-text', tr('Texte affiché'))}
                        <span className={cn('text-xs tabular-nums', tooLong ? 'font-semibold text-rose-700' : 'text-as-muted')}>{tr('{0} s sur {1} s', [Math.ceil(seconds), MAX_SECONDS])}</span>
                      </div>
                      <textarea id="video-text" rows={6} value={text} maxLength={MAX_TEXT_CHARS} disabled={creating} onChange={e => setText(e.target.value)} aria-describedby="video-text-help" aria-invalid={tooLong} placeholder={tr('Générez un texte, ou écrivez le vôtre.')} className={cn(FIELD, 'h-auto py-2.5 leading-relaxed', tooLong && 'border-rose-400')} />
                      <p id="video-text-help" className="mt-1.5 text-xs leading-relaxed text-as-muted">
                        {tooLong ? tr('Ce texte dure plus de 25 secondes. Raccourcissez-le.')
                          : text.trim() ? tr('{0} écran{1} de texte. Vérifiez les caractéristiques : elles varient selon la version du véhicule.', [textScreens(text).length, plural(textScreens(text).length)])
                            : tr('Une ligne ou une phrase par écran.')}
                      </p>
                    </div>
                    <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-as-line pt-4">
                      <span>
                        <span className="block text-sm font-semibold">{tr('Voix')}</span>
                        <span className="mt-0.5 block text-sm text-as-muted">{tr('Une voix de synthèse lit le texte au-dessus de la musique, dans la langue où il est écrit.')}</span>
                      </span>
                      <input type="checkbox" checked={voice} disabled={creating} onChange={e => setVoice(e.target.checked)} aria-label={tr('Lire le texte à voix haute')} className="mt-1 h-6 w-6 shrink-0 accent-as-action" />
                    </label>
                  </div>
                )}
              </section>
            )}

            <section className={cn(CARD, 'max-lg:sticky max-lg:bottom-[4.5rem] max-lg:z-10 max-lg:p-3')}>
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
                  : tr('Créer la vidéo · {0} crédit{1}', [cost, plural(cost)])}
              </button>
              <p className="mt-2 text-center text-xs text-as-muted" aria-live="polite">
                {creating ? tr('Comptez une à deux minutes. Gardez cette page ouverte.')
                  : length ? tr('Durée : environ {0} secondes.', [length]) : tr('Choisissez au moins une photo de la voiture.')}
              </p>
            </section>
          </div>
        </div>
      </div>
      {showVerify && <VerifyEmailModal onClose={() => setShowVerify(false)} />}
    </div>
  )
}
