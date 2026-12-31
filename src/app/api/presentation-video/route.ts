import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { getTr } from '@/i18n/tr.server'
import { routing, type Locale } from '@/i18n/routing-config'
import { trackServerEvent, captureServerException } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { decorName } from '@/lib/carBackgrounds'
import { isEmailVerified } from '@/lib/auth-guards'
import { uploadBuffer } from '@/lib/blob-storage'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { deductCredits, FeatureDisabledError, getAvailableCredits, InsufficientCreditsError, refundCredits, type DeductResult } from '@/lib/credits'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isOwnBlobUrl, PRESENTATION_ORIGINAL } from '@/lib/photo-url'
import { MAX_CORRECTIONS, samePictures } from '@/lib/presentation-video/correction'
import { correctable } from '@/lib/presentation-video/correction.server'
import { readCarBox } from '@/lib/presentation-video/car-box.server'
import {
  DEFAULT_CAMERA, isCameraStyle, isCoverPicture, isInsidePicture, isTooLong, isVideoFormat, isVideoRender, MAX_LINE_CHARS, MAX_PHOTOS, MAX_SENTENCE_CHARS, MIN_PHOTOS,
  PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE, PRESENTATION_TOOL, splitSentences, TimelineTooLongError,
} from '@/lib/presentation-video/plan'
import { MADE } from '@/lib/render-count'
import { renderPresentationVideo, type Brand } from '@/lib/presentation-video/render.server'
import { DEFAULT_TEMPLATE, isVideoTemplate, isFilmLength, isMusicLevel, limitsOf, MUSIC_LEVELS, readCover, readSettings, SHEET_SECONDS, sheetOf, type ShotSettings } from '@/lib/presentation-video/signature'
import { renderSignatureVideo } from '@/lib/presentation-video/signature.server'
import { isVideoView, sceneOf, type ViewKind } from '@/lib/presentation-video/scenario'
import { readVehicle } from '@/lib/presentation-video/vehicle-text.server'
import { readAloud, VoiceFailedError } from '@/lib/presentation-video/voice.server'
import { DEFAULT_MUSIC, isMusicId, MUSICS } from '@/lib/presentation-video/music'
import { DEFAULT_VOICE, isVoiceId } from '@/lib/presentation-video/voices'
import { isRenderId } from '@/lib/render-request'
import { renderStatus } from '@/lib/render-status.server'
import { isSuperuserAccount } from '@/lib/superusers'
import { formatPrice, MAX_PRICE, wholeNumber } from '@/lib/vehicles'
import { vehicleIn } from '@/lib/vehicles.server'
import { settled } from '@/lib/stale-generations'
import { endWithin, type WatchedRun } from '@/lib/watchdog'

export const maxDuration = 600

// Under maxDuration, with the time left to refund (watchdog.ts). A video of ten pictures takes about
// a minute and a half: the voice and the car's place on each picture are asked for at the same time.
// Four asked for together land on one machine and share its two cores: each then passed the 270 s
// it had (12 films out of 108, 31/12/2026).
const WATCHDOG_MS = 540_000
const FAILED_MESSAGE = trKey('La vidéo n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.')
const TOO_LONG_MESSAGE = trKey('Lu à voix haute, ce texte dure plus de 35 secondes. Raccourcissez-le. Aucun crédit n’a été consommé.')
const TOO_LONG_FILM = trKey('Lu à voix haute, ce texte dure plus de 40 secondes. Raccourcissez-le. Aucun crédit n’a été consommé.')
const TOO_LONG_FOR_LENGTH = trKey('Trop d’images ou de texte pour la durée choisie. Retirez-en, ou choisissez une durée plus longue. Aucun crédit n’a été consommé.')
const NO_VOICE_MESSAGE = trKey('La voix n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez, ou décochez « Voix ».')
/** What the library shows as the video's style. */
const STYLE_LABEL = trKey('Vidéo de présentation')

/** A render's file, from its row, never from the request: Blob, or the data URI kept without it. */
async function loadFile(url: string): Promise<Buffer> {
  if (url.startsWith('data:image/')) return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  if (!isOwnBlobUrl(url)) throw new Error('file not on our storage')
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`file unreachable (${res.status})`)
  return Buffer.from(await res.arrayBuffer())
}

// Without a Blob store (local development) the file is kept in the row, as the renders are. In
// production a storage failure fails the video, and refunds it: several megabytes have no place there.
async function store(file: Buffer, mimeType: string, name: string): Promise<string> {
  if (!process.env.BLOB_READ_WRITE_TOKEN && process.env.NODE_ENV !== 'production') return `data:${mimeType};base64,${file.toString('base64')}`
  return uploadBuffer(file, mimeType, name)
}

/** A line of the scenario as the form sends it: the picture, the view the dealer gave it, its sentences. */
interface AskedLine { photoId: string; view: string | null; text: string; settings: ShotSettings }

/**
 * The scenario of a request. The form sends one line per picture; a page opened before it did sends
 * the pictures and one text, whose sentences are then shared out over the pictures in order.
 */
function readLines(body: Record<string, unknown> | null): AskedLine[] | null {
  if (Array.isArray(body?.lines)) {
    const lines = body.lines.map((l: unknown) => {
      const { photoId, view, text, settings } = (l ?? {}) as Record<string, unknown>
      return typeof photoId === 'string' && (text === undefined || typeof text === 'string')
        ? { photoId, view: typeof view === 'string' ? view : null, text: (text as string | undefined)?.trim() ?? '', settings: readSettings(settings) }
        : null
    })
    return lines.every(Boolean) ? lines as AskedLine[] : null
  }
  if (!Array.isArray(body?.photoIds) || !body.photoIds.every(id => typeof id === 'string')) return null
  const ids = body.photoIds as string[]
  const sentences = typeof body.text === 'string' ? splitSentences(body.text) : []
  return ids.map((photoId, i) => ({
    photoId,
    view: null,
    settings: readSettings(null),
    text: sentences.slice(Math.floor((i * sentences.length) / ids.length), Math.floor(((i + 1) * sentences.length) / ids.length)).join(' '),
  }))
}

// Answers in the shape of /api/background-swap ({ results: [one] }), so that a phone whose
// connection drops finds its video again the same way (render-request.ts).
export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const userId = session.user.id

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const refuse = (error: string) => NextResponse.json({ error }, { status: 400 })
  const { format, renderId } = body ?? {}
  const asked = readLines(body)
  if (!asked || new Set(asked.map(l => l.photoId)).size !== asked.length || asked.length < MIN_PHOTOS || asked.length > MAX_PHOTOS) {
    return refuse(trKey('Choisissez entre 1 et 10 photos.'))
  }
  if (!isVideoFormat(format)) return refuse(trKey('Format de vidéo invalide.'))
  if (!isRenderId(renderId)) return refuse(trKey('Demande invalide. Rechargez la page.'))
  const sentences = asked.map(l => splitSentences(l.text))
  if (asked.some(l => l.text.length > MAX_LINE_CHARS) || sentences.flat().some(s => s.length > MAX_SENTENCE_CHARS)) {
    return refuse(trKey('Une phrase est trop longue pour l’écran d’un téléphone. Raccourcissez-la.'))
  }
  const withText = sentences.some(l => l.length > 0)
  // On unless turned off: a page opened before the choice existed gets the music too.
  const music = body?.music !== false
  // The camera the dealer chose (plan.ts, CAMERA_STYLES); none from a page opened before the choice.
  const camera = isCameraStyle(body?.camera) ? body.camera : DEFAULT_CAMERA
  const voice = withText && body?.voice !== false
  const vehicle = readVehicle(body?.vehicle)
  // The film asked for: the report, or the signature one with the choices only it has.
  const template = isVideoTemplate(body?.template) ? body.template : DEFAULT_TEMPLATE
  const signature = template === 'signature'
  const captions = body?.captions !== false
  const showMileage = body?.showMileage !== false
  const price = wholeNumber(body?.price ?? null)
  if (signature && (price === undefined || (price !== null && price > MAX_PRICE))) return refuse(trKey('Le prix n’est pas valide.'))
  // Words that are neither written nor said would be paid for nothing.
  if (signature && withText && !captions && !voice) return refuse(trKey('Gardez les sous-titres ou la voix, ou retirez le texte.'))
  const closing = body?.sheet !== false
  const length = signature && isFilmLength(body?.length) ? body.length : 'auto'
  const limits = limitsOf(length)
  const voiceId = signature && isVoiceId(body?.voiceId) ? body.voiceId : DEFAULT_VOICE
  const musicLevel = signature && isMusicLevel(body?.musicLevel) ? body.musicLevel : 'normale'
  const musicId = signature && isMusicId(body?.musicId) ? body.musicId : DEFAULT_MUSIC
  // The logo and the phone number, wherever they are shown.
  const branded = !signature || body?.brand !== false
  const cover = signature ? readCover(body?.cover) : null

  const found = await db.photo.findMany({
    where: { id: { in: asked.map(l => l.photoId) }, status: 'ENHANCED', workspace: { members: { some: { userId } } } },
    select: { id: true, workspaceId: true, enhancedUrl: true, toolsUsed: true, styleUsed: true, generationInput: true },
  })
  const photos = asked.flatMap(l => found.find(p => p.id === l.photoId && p.enhancedUrl && !isVideoRender(p.toolsUsed)) ?? [])
  if (photos.length !== asked.length || new Set(photos.map(p => p.workspaceId)).size !== 1) {
    return NextResponse.json({ error: trKey('Une de ces photos n’est plus disponible. Rechargez la page.') }, { status: 404 })
  }
  // One place, several angles: outside, the car never jumps from one decor to another. The inside
  // has none of its own to keep.
  const kinds: ViewKind[] = photos.map(p => (isInsidePicture(p.toolsUsed) ? 'interior' : 'exterior'))
  if (new Set(photos.filter((_, i) => kinds[i] === 'exterior').map(p => decorName(p.styleUsed))).size > 1) {
    return refuse(trKey('Choisissez des photos de l’extérieur prises dans le même décor.'))
  }
  // The view the dealer chose, or the one the render was made with.
  const views = photos.map((p, i) => {
    const input = (p.generationInput ?? {}) as { roomView?: unknown; shot?: unknown }
    const own = kinds[i] === 'exterior' ? input.roomView : input.shot
    return isVideoView(asked[i].view, kinds[i]) ? asked[i].view! : isVideoView(own, kinds[i]) ? own : null
  })
  const { workspaceId } = photos[0]
  // The cover is one of the film's pictures, or the scene drawn for it (api/retouch, `cover`).
  const coverScene = cover && !asked.some(l => l.photoId === cover.photoId)
    ? await db.photo.findFirst({ where: { id: cover.photoId, workspaceId, status: 'ENHANCED' }, select: { enhancedUrl: true, toolsUsed: true } }) : null
  const drawnCover = coverScene?.enhancedUrl && isCoverPicture(coverScene.toolsUsed) ? coverScene.enhancedUrl : null
  const coverAt = !cover ? -1 : drawnCover ? 0 : asked.findIndex(l => l.photoId === cover.photoId)

  // The same video asked for again, its first answer lost on the way: never made nor paid twice.
  const row = () => db.photo.findFirst({ where: { id: renderId, workspaceId } })
  const known = renderStatus(await settled(await row(), row))
  if (known.state === 'processing') return NextResponse.json({ results: [{ pending: true }] })
  if (known.state !== 'unknown') return NextResponse.json({ results: [known.result] })

  // A correction of a video already paid for (correction.ts). Refused rather than charged when it is
  // no longer one: the form announced it free.
  const correcting = typeof body?.correctionOf === 'string' ? await correctable(body.correctionOf, workspaceId) : null
  if (body?.correctionOf && (!correcting || correcting.left < 1 || !samePictures(correcting.root, photos.map(p => p.id)))) {
    return NextResponse.json({ error: trKey('Cette vidéo ne peut plus être corrigée gratuitement. Rechargez la page pour en créer une nouvelle.') }, { status: 409 })
  }
  // The text added to a video bought without it is paid for, alone, once.
  const textDue = withText && !correcting?.textPaid
  const vehicleId = await vehicleIn(workspaceId, body?.vehicleId)

  const [verified, isSuperuser, workspace, kit] = await Promise.all([
    isEmailVerified(userId),
    isSuperuserAccount(session.user),
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { plan: true, publicPhone: true } }),
    getDefaultBrandKit(workspaceId),
  ])
  if (!verified) {
    return NextResponse.json({ error: 'email_not_verified', message: trKey('Vérifiez votre adresse e-mail pour créer une vidéo.') }, { status: 403 })
  }
  // The end card needs the dealer's logo. The name goes with it unless it is only the account's
  // own (a workspace is first named after the person who opened it).
  const cardName = kit.businessName && kit.businessName !== 'My Workspace' && kit.businessName !== session.user.name ? kit.businessName : ''
  const card = branded && !!kit.logoUrl
  const contact = branded ? workspace.publicPhone : null
  const withSheet = signature && closing && (!!vehicle || card)
  const cardSeconds = signature ? (withSheet ? SHEET_SECONDS : 0) : card
  const holds = signature ? asked.map(l => l.settings.hold) : undefined
  // Clearly too long, before anything is paid: the real voice decides afterwards.
  if (length !== 'auto' && isTooLong(sentences, cardSeconds, holds, limits)) return refuse(TOO_LONG_FOR_LENGTH)
  if ((withText || holds?.some(Boolean)) && isTooLong(sentences, cardSeconds, holds, limits)) return refuse(signature ? trKey('Ce texte dure plus de 40 secondes. Raccourcissez-le.') : trKey('Ce texte dure plus de 35 secondes. Raccourcissez-le.'))

  const analytics = { userId, email: session.user.email ?? null, plan: workspace.plan, workspaceId }
  let deduction: DeductResult | null = null
  if (!isSuperuser && (!correcting || textDue)) {
    try {
      deduction = correcting
        ? await deductCredits(workspaceId, PRESENTATION_TEXT_FEATURE)
        : await deductCredits(workspaceId, PRESENTATION_FEATURE, { withFeatures: withText ? [PRESENTATION_TEXT_FEATURE] : [] })
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        trackServerEvent(ANALYTICS_EVENTS.OUT_OF_CREDITS, { ...analytics, remainingCredits: err.available, featureKey: PRESENTATION_FEATURE, required: err.required, available: err.available })
        return NextResponse.json({ error: 'insufficient_credits', message: 'Crédits insuffisants', available: err.available, required: err.required }, { status: 402 })
      }
      if (err instanceof FeatureDisabledError) return NextResponse.json({ error: trKey('La création de vidéos est momentanément indisponible.') }, { status: 503 })
      throw err
    }
  }
  const refund = async (reason: string, photoId?: string) => {
    if (deduction) await refundCredits(workspaceId, deduction, { featureKey: PRESENTATION_FEATURE, photoId, notes: `Automatic refund: ${reason}` })
  }

  try {
    await db.photo.create({
      data: {
        id: renderId, workspaceId, vehicleId, originalUrl: PRESENTATION_ORIGINAL, status: 'PROCESSING', styleUsed: STYLE_LABEL, toolsUsed: [PRESENTATION_TOOL], createdById: userId,
        // Counted from the start: two corrections asked for at once are two.
        ...(correcting ? { generationInput: { correctionOf: correcting.rootId } } : {}),
      },
    })
  } catch (err) {
    // Two requests for one video at the same instant: the first has the row.
    if ((err as { code?: unknown })?.code === 'P2002') {
      await refund('duplicate request')
      return NextResponse.json({ results: [{ pending: true }] })
    }
    await refund('error')
    captureServerException(err, userId)
    return NextResponse.json({ error: FAILED_MESSAGE }, { status: 500 })
  }

  const start = Date.now()
  const run: WatchedRun = { finishing: false, abandoned: false }
  const stop = new AbortController()
  const apiKey = process.env.GEMINI_API_KEY ?? ''

  const work = async () => {
    // Linked at once: a function killed on the way is refunded from the ledger (stale-generations.ts).
    if (deduction) await db.creditTransaction.updateMany({ where: { id: { in: deduction.transactionIds } }, data: { photoId: renderId } })
    const images = Promise.all(photos.map(p => loadFile(p.enhancedUrl!)))
    // The voice, the car's place on each outside picture and the logo, all at once.
    // A cover that cannot be read is left out: the film is made all the same, with a cover of its own.
    const scene = drawnCover ? loadFile(drawnCover).then(async image => ({ image, box: await readCarBox(apiKey, image) })).catch(() => null) : null
    const [files, spoken, boxes, logo, coverPicture] = await Promise.all([
      images,
      voice ? readAloud(apiKey, sentences.flat(), voiceId) : undefined,
      images.then(all => Promise.all(all.map((file, i) => (kinds[i] === 'exterior' ? readCarBox(apiKey, file) : null)))),
      card ? loadFile(kit.logoUrl!).catch(() => null) : null,
      scene,
    ])
    console.info('[presentation-video] sources', Date.now() - start, 'ms')
    const brand: Brand | null = card && (logo || cardName) ? { logo, name: cardName } : null
    const pictures = files.map((image, i) => ({ image, scene: { ...sceneOf({ view: views[i], kind: kinds[i] }), kind: kinds[i] }, box: boxes[i] }))
    const drawSignature = async () => {
      const tr = await getTr(routing.locales.includes(body?.locale as Locale) ? body!.locale as Locale : 'fr')
      // A rental's price is a day's: « 149 € » alone read as the price of the car.
      const priced = price ? (body?.perDay === true ? tr('{0} / jour', [formatPrice(price, tr)]) : formatPrice(price, tr)) : null
      return renderSignatureVideo({
        pictures, lines: sentences, format, music, voice: spoken, captions,
        car: vehicle,
        settings: asked.map(l => l.settings),
        limits,
        musicLevel: MUSIC_LEVELS[musicLevel],
        cover: cover && coverAt >= 0 ? { index: coverAt, title: cover.title, price: priced, picture: coverPicture } : null,
        musicFile: MUSICS.find(m => m.id === musicId)!.file,
        brand: closing ? brand : null,
        sheet: !withSheet ? null : vehicle
          ? sheetOf({ ...vehicle, fuel: vehicle.fuel && tr(vehicle.fuel), gearbox: vehicle.gearbox && tr(vehicle.gearbox) }, { year: tr('Année'), mileage: tr('Kilométrage'), engine: tr('Motorisation'), more: tr('Points forts'), gearbox: tr('Boîte') }, { price: priced, contact, showMileage })
          : { title: cardName, rows: [], price: null, contact },
      }, stop.signal)
    }
    const film = signature ? await drawSignature() : await renderPresentationVideo({
      pictures,
      lines: sentences,
      format,
      music,
      camera,
      voice: spoken,
      brand,
      title: vehicle && withText ? `${vehicle.make} ${vehicle.model} · ${vehicle.year}` : undefined,
      names: vehicle ? [vehicle.make, vehicle.model] : [],
    }, stop.signal)
    if (run.abandoned) throw new Error('abandoned')
    run.finishing = true

    const [enhancedUrl, thumbnailUrl] = await Promise.all([
      store(film.video, 'video/mp4', `video-${renderId}.mp4`),
      store(film.poster, 'image/jpeg', `video-${renderId}.jpg`),
    ])
    const processingMs = Date.now() - start
    await db.photo.update({
      where: { id: renderId },
      data: {
        enhancedUrl, thumbnailUrl, status: 'ENHANCED', processingMs, width: film.width, height: film.height, sizeBytes: film.video.length,
        generationInput: {
          photoIds: photos.map(p => p.id),
          lines: photos.map((p, i) => ({ photoId: p.id, view: views[i], kind: kinds[i], sentences: sentences[i], carFound: kinds[i] === 'exterior' ? !!boxes[i] : null, ...(signature ? { settings: asked[i].settings } : {}) })),
          format, seconds: film.timeline.seconds, tempo: film.timeline.tempo, card: !!brand, music, camera, voice,
          vehicle: vehicle ? { ...vehicle } : null,
          textPaid: withText || !!correcting?.textPaid,
          ...(signature ? { template, captions, showMileage, sheet: closing, price: price ?? null, length, voiceId, musicLevel, musicId, brand: branded, cover: coverAt >= 0 ? cover : null } : {}),
          ...(correcting ? { correctionOf: correcting.rootId } : {}),
        },
      },
    })
    return { photoId: renderId, enhancedUrl, processingMs, coverUrl: thumbnailUrl }
  }

  const fail = async (err: unknown, reason: 'timeout' | 'error', status: number) => {
    const message = err instanceof TimelineTooLongError ? (length !== 'auto' ? TOO_LONG_FOR_LENGTH : signature ? TOO_LONG_FILM : TOO_LONG_MESSAGE) : err instanceof VoiceFailedError ? NO_VOICE_MESSAGE : FAILED_MESSAGE
    stop.abort()
    const detail = err instanceof Error ? err.message : String(err)
    console.error('[presentation-video]', detail)
    if (reason === 'error' && !(err instanceof TimelineTooLongError)) captureServerException(err, userId)
    // Whoever turns the row from « processing » to « failed » gives the credits back, and only once:
    // the stale-generation cleanup claims it the same way.
    const claimed = await db.photo.updateMany({
      where: { id: renderId, status: 'PROCESSING' },
      data: { status: 'FAILED', errorMessage: detail.slice(0, 1000), generationInput: { failure: { message, status } } },
    })
    if (claimed.count > 0) await refund(reason, renderId)
    trackServerEvent(ANALYTICS_EVENTS.RENDER_FAILED, { ...analytics, remainingCredits: 0, featureKey: PRESENTATION_FEATURE, reason, refunded: !!deduction, processingMs: Date.now() - start })
    return NextResponse.json({ error: message, results: [{ photoId: renderId, error: message, status }] }, { status })
  }

  try {
    const watched = await endWithin(work(), WATCHDOG_MS, run)
    if (!watched.ended) return await fail(new Error(`watchdog: no end after ${WATCHDOG_MS / 1000} s`), 'timeout', 504)
    const credits = isSuperuser ? null : (await getAvailableCredits(workspaceId)).total
    trackServerEvent(ANALYTICS_EVENTS.VIDEO_GENERATED, { ...analytics, remainingCredits: credits ?? 0, processingMs: watched.value.processingMs })
    const videos = await db.photo.count({ where: { workspaceId, status: MADE.status, toolsUsed: { array_contains: [PRESENTATION_TOOL] } } })
    if (videos === 1) trackServerEvent(ANALYTICS_EVENTS.FIRST_VIDEO_GENERATED, { ...analytics, remainingCredits: credits ?? 0 })
    if (deduction) {
      trackServerEvent(ANALYTICS_EVENTS.CREDITS_CONSUMED, { ...analytics, remainingCredits: credits ?? 0, featureKey: PRESENTATION_FEATURE, amount: deduction.monthlySpent + deduction.bonusSpent })
    }
    return NextResponse.json({ results: [watched.value], credits, correctionsLeft: correcting ? correcting.left - 1 : MAX_CORRECTIONS })
  } catch (err) {
    return await fail(err, 'error', 500)
  }
}
