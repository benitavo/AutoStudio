'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Camera, Check, Loader2, RotateCcw, Smartphone, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTr } from '@/i18n/tr'
import { trKey } from '@/i18n/tr-core'
import { validatePhotoFile } from '@/lib/photo-file'
import { guidedFileName } from '@/lib/car-view'
import {
  GUIDED_SHOTS, TILT_MAX, TILT_MIN, adviseHold, frameCrop, nextMissing, readHold,
  type GuidedShot, type Hold, type HoldAdvice,
} from '@/lib/guided-shots'
import { OUTLINES } from './guided-shoot-outlines'

// The guided shoot: seven imposed angles, once around the car, taken from the page itself. The
// car's outline is laid over the camera at the right height and distance, and the phone's tilt
// says when it is held too high or too low (guided-shots.ts). The photos go straight to the
// editor. Without a camera in the page (refused, none, old browser), the same steps go through the
// phone's own camera application.

type Phase = 'intro' | 'shoot' | 'review' | 'recap'
type CameraState = 'off' | 'starting' | 'on' | 'unavailable'
interface Shot { file: File; url: string; advice: HoldAdvice | null }

const ADVICE: Record<HoldAdvice, string> = {
  good: trKey('Bonne hauteur : prenez la photo'),
  'too-high': trKey('Trop haut : descendez le téléphone à hauteur de poitrine'),
  'too-low': trKey('Trop bas : remontez le téléphone à hauteur de poitrine'),
  crooked: trKey('Photo penchée : redressez le téléphone'),
  'rotation-locked': trKey('Déverrouillez la rotation de l’écran, ou tenez le téléphone droit'),
}
const REVIEW_WARNING: Partial<Record<HoldAdvice, string>> = {
  'too-high': trKey('Photo prise de trop haut : mieux vaut la reprendre.'),
  'too-low': trKey('Photo prise de trop bas : mieux vaut la reprendre.'),
  crooked: trKey('Photo penchée : mieux vaut la reprendre.'),
  'rotation-locked': trKey('Photo couchée : mieux vaut la reprendre.'),
}

const PRIMARY = 'min-h-12 px-5 rounded-xl bg-as-action hover:bg-as-action-hover text-as-ink text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50'
const SECONDARY = 'min-h-12 px-5 rounded-xl border border-white/30 hover:border-white/60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2'

function Outline({ shot, className }: { shot: GuidedShot; className?: string }) {
  const { body, details } = OUTLINES[shot.view]
  return (
    <svg viewBox="0 0 400 300" aria-hidden className={cn('pointer-events-none', className)}>
      <g fill="none" strokeLinejoin="round" transform={shot.mirrored ? 'matrix(-1 0 0 1 400 0)' : undefined}>
        {/* A dark line under the white one: it stays visible on a white car as on a black one. */}
        <path d={body + details} stroke="#15171A" strokeOpacity={0.55} strokeWidth={4} />
        <path d={details} stroke="#fff" strokeOpacity={0.75} strokeWidth={1} />
        <path d={body} stroke="#fff" strokeWidth={2} />
      </g>
    </svg>
  )
}

/** The car seen from above, front at the top, and where to stand. */
function StandPlan({ shot, className }: { shot: GuidedShot; className?: string }) {
  const a = (shot.azimuth * Math.PI) / 180
  const x = 50 - 38 * Math.sin(a)
  const y = 50 - 38 * Math.cos(a)
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <circle cx="50" cy="50" r="38" fill="none" stroke="#fff" strokeOpacity="0.25" strokeDasharray="3 4" />
      <rect x="39" y="27" width="22" height="46" rx="7" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M42 41Q50 36 58 41M43 64Q50 67 57 64" fill="none" stroke="#fff" strokeWidth="1.5" />
      <line x1={x} y1={y} x2="50" y2="50" stroke="#F2A93B" strokeWidth="1.5" strokeDasharray="2 3" />
      <circle cx={x} cy={y} r="7" fill="#F2A93B" />
    </svg>
  )
}

/** The phone's tilt on a scale: the marker belongs in the middle zone. */
function TiltGauge({ hold, good }: { hold: Hold; good: boolean }) {
  // Six degrees past either limit fill the scale.
  const at = (deg: number) => Math.max(0, Math.min(100, ((TILT_MAX + 6 - deg) / (TILT_MAX - TILT_MIN + 12)) * 100))
  return (
    <div aria-hidden className="absolute right-2.5 top-1/2 -translate-y-1/2 h-2/5 w-2 rounded-full bg-as-ink/70">
      <div className="absolute inset-x-0 rounded-full bg-emerald-400/80" style={{ bottom: `${100 - at(TILT_MIN)}%`, top: `${at(TILT_MAX)}%` }} />
      <div className={cn('absolute -inset-x-1 h-1.5 -translate-y-1/2 rounded-full ring-1 ring-as-ink', good ? 'bg-white' : 'bg-as-action')} style={{ top: `${at(hold.down)}%` }} />
    </div>
  )
}

/** How the phone is held, or null on a device that does not say. */
function useHold(active: boolean): Hold | null {
  const [hold, setHold] = useState<Hold | null>(null)
  useEffect(() => {
    if (!active) return
    let smooth: Hold | null = null
    let shownAt = 0
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return
      const next = readHold(e.beta, e.gamma)
      // Hands shake: the values are eased, and shown ten times a second.
      smooth = smooth && smooth.sideways === next.sideways
        ? { down: smooth.down + (next.down - smooth.down) * 0.2, roll: smooth.roll + (next.roll - smooth.roll) * 0.2, sideways: next.sideways }
        : next
      if (e.timeStamp - shownAt < 100) return
      shownAt = e.timeStamp
      setHold(smooth)
    }
    window.addEventListener('deviceorientation', onTilt)
    return () => { window.removeEventListener('deviceorientation', onTilt); setHold(null) }
  }, [active])
  return hold
}

function useLandscape(): boolean {
  const [landscape, setLandscape] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(orientation: landscape)')
    const read = () => setLandscape(query.matches)
    read()
    query.addEventListener('change', read)
    return () => query.removeEventListener('change', read)
  }, [])
  return landscape
}

/** `onDone` receives the photos taken, in the order of the walk; it is also called on closing, so
 *  that a shoot cut short loses nothing. */
export function GuidedShoot({ onDone }: { onDone: (files: File[]) => void }) {
  const tr = useTr()
  const [phase, setPhase] = useState<Phase>('intro')
  const [index, setIndex] = useState(0)
  const [shots, setShots] = useState<(Shot | null)[]>(() => GUIDED_SHOTS.map(() => null))
  const [draft, setDraft] = useState<Shot | null>(null)
  const [camera, setCamera] = useState<CameraState>('off')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const nativeRef = useRef<HTMLInputElement>(null)
  const closed = useRef(false)
  const urls = useRef(new Set<string>())
  const capturing = useRef(false)

  const shot = GUIDED_SHOTS[index]
  const label = tr(shot.label)
  const count = shots.filter(Boolean).length
  const landscape = useLandscape()
  const hold = useHold(camera === 'on' && phase === 'shoot')
  const advice = hold ? adviseHold(hold, landscape) : null

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => { t.onended = null; t.stop() })
    streamRef.current = null
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    setReady(false)
    setCamera('starting')
    try {
      // The editor sends 2000 px at most: a larger stream would only heat the phone.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
      })
      if (closed.current) { stream.getTracks().forEach(t => t.stop()); return }
      streamRef.current = stream
      // The phone takes the camera back during a call or in another application.
      stream.getVideoTracks()[0].onended = () => { streamRef.current = null; setReady(false); setCamera('off') }
      setCamera('on')
    } catch {
      if (!closed.current) setCamera('unavailable')
    }
  }, [stopCamera])

  useEffect(() => {
    closed.current = false
    const made = urls.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => {
      closed.current = true
      stopCamera()
      document.body.style.overflow = overflow
      made.forEach(u => URL.revokeObjectURL(u))
      made.clear()
    }
  }, [stopCamera])

  // The video element only exists on the shooting screen: the stream is plugged in each time.
  useEffect(() => {
    const video = videoRef.current
    if (camera !== 'on' || phase !== 'shoot' || !video) return
    video.srcObject = streamRef.current
    video.play().catch(() => {})
    return () => { video.srcObject = null; setReady(false) }
  }, [camera, phase])

  const begin = () => {
    // iPhone: the tilt has to be asked for, from a tap and before anything is awaited. Refused or
    // missing, the outline alone guides.
    const Orientation = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined
    Orientation?.requestPermission?.().catch(() => {})
    setPhase('shoot')
    void startCamera()
  }

  const review = (file: File, held: HoldAdvice | null) => {
    const url = URL.createObjectURL(file)
    urls.current.add(url)
    setError(null)
    setDraft({ file, url, advice: held })
    setPhase('review')
  }

  const capture = async () => {
    const video = videoRef.current
    if (!video?.videoWidth || capturing.current) return
    capturing.current = true
    try {
      const crop = frameCrop(video.videoWidth, video.videoHeight)
      const canvas = document.createElement('canvas')
      canvas.width = crop.width
      canvas.height = crop.height
      canvas.getContext('2d')?.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (!blob) { setError(tr('La photo n’a pas pu être prise. Réessayez.')); return }
      review(new File([blob], guidedFileName(index, 'jpg'), { type: 'image/jpeg' }), advice)
    } finally {
      capturing.current = false
    }
  }

  const pickNative = (file: File) => {
    const refused = validatePhotoFile(file, tr)
    if (refused) { setError(refused); return }
    // Named after its angle like the others: the editor picks the background by it (car-view.ts).
    review(new File([file], guidedFileName(index, /\.([a-z]+)$/i.exec(file.name)?.[1] ?? 'jpg'), { type: file.type }), null)
  }

  const goTo = (i: number) => { setError(null); setDraft(null); setIndex(i); setPhase('shoot') }

  const keep = () => {
    if (!draft) return
    const next = shots.map((s, i) => (i === index ? draft : s))
    setShots(next)
    setDraft(null)
    // A photo taken again from the summary goes back to it; so does the last one of the walk.
    const following = nextMissing(next.map(Boolean), index)
    if (following === null || following < index) setPhase('recap')
    else goTo(following)
  }

  const skip = () => {
    const following = shots.findIndex((s, i) => i > index && !s)
    if (following === -1) setPhase('recap')
    else goTo(following)
  }

  const finish = useCallback(() => {
    onDone(shots.flatMap(s => (s ? [s.file] : [])))
  }, [onDone, shots])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finish])

  const warning = draft?.advice ? REVIEW_WARNING[draft.advice] : undefined
  const HeightIcon = advice === 'too-high' ? ArrowDown : advice === 'too-low' ? ArrowUp : advice === 'good' ? Check : RotateCcw
  const steps = useMemo(() => [
    tr('Dehors ou dans un endroit clair, avec 5 mètres libres autour de la voiture.'),
    tr('Téléphone à hauteur de poitrine (environ 1,30 m), tenu à l’horizontale.'),
    tr('Reculez ou avancez jusqu’à ce que la voiture remplisse le gabarit.'),
  ], [tr])

  return (
    <div
      ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tr('Photos guidées')} data-guided-shoot={phase}
      className="on-ink fixed inset-0 z-[100] flex flex-col bg-as-ink text-white overflow-y-auto overscroll-contain outline-none"
    >
      {(phase === 'intro' || phase === 'recap') && (
        <div className="m-auto w-full max-w-2xl px-5 py-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-display font-bold text-3xl leading-none">
              {phase === 'intro' ? tr('7 photos, tout autour de la voiture') : tr('{0} photo{1} sur 7', [count, count > 1 ? 's' : ''])}
            </h2>
            <button type="button" onClick={finish} aria-label={tr('Fermer')} className="-mt-2 -mr-2 grid place-items-center w-11 h-11 shrink-0 rounded-lg hover:bg-white/10"><X className="w-5 h-5" /></button>
          </div>

          {phase === 'intro' ? (
            <>
              <ol className="mt-5 space-y-3 text-[15px] leading-relaxed text-white/80">
                {steps.map((text, i) => (
                  <li key={text} className="flex gap-3"><span className="font-semibold text-as-sand">{i + 1}</span>{text}</li>
                ))}
              </ol>
              <ul className="mt-6 grid grid-cols-4 sm:grid-cols-7 gap-x-2 gap-y-3">
                {GUIDED_SHOTS.map(s => (
                  <li key={s.id} className="text-center text-[11px] leading-tight text-white/70"><Outline shot={s} className="w-full" />{tr(s.label)}</li>
                ))}
              </ul>
              <button type="button" onClick={begin} className={cn(PRIMARY, 'mt-7 w-full')}><Camera className="w-4 h-4" />{tr('Ouvrir l’appareil photo')}</button>
              <p className="mt-3 hidden lg:flex items-center justify-center gap-2 text-sm text-white/70"><Smartphone className="w-4 h-4" />{tr('À faire depuis votre téléphone : ouvrez AutoStudio dans son navigateur.')}</p>
            </>
          ) : (
            <>
              <p className="mt-3 text-[15px] text-white/80">{tr('Touchez une photo pour la reprendre.')}</p>
              <ul className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {GUIDED_SHOTS.map((s, i) => {
                  const taken = shots[i]
                  return (
                    <li key={s.id}>
                      <button type="button" onClick={() => goTo(i)} className="w-full text-left text-xs text-white/80">
                        <span className={cn('relative block aspect-[4/3] rounded-img overflow-hidden mb-1.5', !taken && 'border border-dashed border-white/40')}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {taken ? <img src={taken.url} alt="" className="w-full h-full object-cover" /> : <Outline shot={s} className="w-full h-full opacity-60" />}
                        </span>
                        {tr(s.label)}{!taken && <span className="block text-as-sand">{tr('À prendre')}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
              <button type="button" onClick={finish} disabled={count === 0} className={cn(PRIMARY, 'mt-7 w-full')}><Check className="w-4 h-4" />{tr('Continuer et choisir le fond')}</button>
            </>
          )}
        </div>
      )}

      {(phase === 'shoot' || phase === 'review') && (
        <div className="flex-1 flex flex-col landscape:flex-row landscape:items-center">
          {/* The frame shows exactly what the photo keeps, whichever way the phone is held. */}
          <div className="relative w-full landscape:w-[min(133.33dvh,calc(100vw-16rem))] aspect-[4/3] shrink-0 bg-black overflow-hidden">
            {phase === 'review' && draft ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={draft.url} alt={label} className="absolute inset-0 w-full h-full object-contain" />
            ) : (
              <>
                {camera === 'on' && (
                  <video ref={videoRef} playsInline muted autoPlay onLoadedData={() => setReady(true)} className="absolute inset-0 w-full h-full object-cover" />
                )}
                {camera === 'starting' && <Loader2 className="absolute inset-0 m-auto w-8 h-8 animate-spin text-white/60" />}
                <Outline shot={shot} className="absolute inset-0 w-full h-full" />
                {hold && advice !== 'rotation-locked' && <TiltGauge hold={hold} good={advice === 'good'} />}
                {advice && (
                  <p role="status" data-advice={advice} className={cn('absolute top-2 inset-x-2 mx-auto w-fit max-w-full flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] leading-snug font-semibold', advice === 'good' ? 'bg-emerald-700 text-white' : 'bg-as-action text-as-ink')}>
                    <HeightIcon className="w-4 h-4 shrink-0" aria-hidden />{tr(ADVICE[advice])}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="flex-1 min-w-0 w-full landscape:h-dvh landscape:overflow-y-auto flex flex-col gap-3 px-4 py-3">
            <div className="flex items-start gap-3">
              <StandPlan shot={shot} className="w-16 h-16 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-as-sand">{tr('Photo {0} sur 7', [index + 1])}</p>
                <h2 className="font-display font-bold text-xl leading-tight">{label}</h2>
              </div>
              <button type="button" onClick={finish} aria-label={tr('Fermer')} className="-mt-1 -mr-2 grid place-items-center w-11 h-11 shrink-0 rounded-lg hover:bg-white/10"><X className="w-5 h-5" /></button>
            </div>

            {/* The whole walk at a glance; on its side the phone has no room for it. */}
            <ol className="grid grid-cols-7 gap-1.5 landscape:hidden">
              {GUIDED_SHOTS.map((s, i) => {
                const taken = shots[i]
                return (
                  <li key={s.id}>
                    <button
                      type="button" onClick={() => goTo(i)} disabled={phase === 'review'} aria-label={tr(s.label)} aria-current={i === index ? 'step' : undefined}
                      className={cn('hit-area relative block w-full aspect-[4/3] rounded-img border', i === index ? 'border-as-action border-2' : taken ? 'border-white/60' : 'border-white/20')}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {taken ? <img src={taken.url} alt="" className="w-full h-full object-cover" /> : <Outline shot={s} className="w-full h-full" />}
                      {taken && <Check className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-600 p-0.5" strokeWidth={3} aria-hidden />}
                    </button>
                  </li>
                )
              })}
            </ol>

            {phase === 'review' ? (
              <>
                <p className={cn('text-sm leading-snug', warning ? 'text-as-sand font-semibold' : 'text-white/80')}>
                  {warning ? tr(warning) : tr('La voiture est-elle entière et nette ?')}
                </p>
                <div className="mt-auto grid grid-cols-2 landscape:grid-cols-1 gap-3 pb-3">
                  <button type="button" onClick={() => goTo(index)} className={cn(warning ? PRIMARY : SECONDARY)}><RotateCcw className="w-4 h-4" />{tr('Reprendre')}</button>
                  <button type="button" onClick={keep} className={cn(warning ? SECONDARY : PRIMARY)}><Check className="w-4 h-4" />{tr('Garder')}</button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm leading-snug text-white/80">{tr(shot.hint)}</p>
                {camera === 'on' && !hold && <p className="text-xs leading-snug text-white/65">{tr('Téléphone à hauteur de poitrine : ni accroupi, ni bras levés.')}</p>}
                {camera === 'on' && !landscape && <p className="text-xs leading-snug text-white/65">{tr('Tournez le téléphone à l’horizontale pour une photo plus nette.')}</p>}
                {camera === 'unavailable' && <p className="text-sm leading-snug text-as-sand">{tr('L’appareil photo n’est pas accessible depuis cette page. Autorisez-le dans les réglages du navigateur, ou prenez la photo avec l’application du téléphone, en suivant le gabarit.')}</p>}
                {error && <p role="alert" className="text-sm text-as-sand">{error}</p>}
                <div className="mt-auto flex flex-col items-center gap-1 pb-3">
                  {camera === 'unavailable' ? (
                    <>
                      <button type="button" onClick={() => nativeRef.current?.click()} className={cn(PRIMARY, 'w-full')}><Camera className="w-4 h-4" />{tr('Prendre avec le téléphone')}</button>
                      <button type="button" onClick={() => void startCamera()} className="min-h-11 px-3 text-sm text-white/80 underline underline-offset-4">{tr('Réessayer ici')}</button>
                    </>
                  ) : camera === 'off' ? (
                    <button type="button" onClick={() => void startCamera()} className={cn(PRIMARY, 'w-full')}><Camera className="w-4 h-4" />{tr('Rouvrir l’appareil photo')}</button>
                  ) : (
                    <button
                      type="button" onClick={() => void capture()} disabled={!ready} aria-label={tr('Prendre la photo')}
                      className={cn('w-[72px] h-[72px] rounded-full border-4 p-1 transition-colors disabled:opacity-40', advice === 'good' ? 'border-emerald-400' : 'border-white')}
                    ><span className="block w-full h-full rounded-full bg-white active:bg-as-sand" /></button>
                  )}
                  <button type="button" onClick={skip} className="min-h-11 px-3 text-sm text-white/80 underline underline-offset-4">{tr('Passer cet angle')}</button>
                </div>
              </>
            )}
          </div>
          <input
            ref={nativeRef} type="file" accept="image/*" capture="environment" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) pickNative(f); e.target.value = '' }}
          />
        </div>
      )}
    </div>
  )
}
