import { NextRequest, NextResponse, after } from 'next/server'
import sharp from 'sharp'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { vehicleIn } from '@/lib/vehicles.server'
import { CAR_BACKGROUNDS, OWN_PLACE, OWN_PLACE_SLUG, isModelledRoom } from '@/lib/carBackgrounds'
import { loadBackgroundReference, loadFlatDecor } from '@/lib/background-reference.server'
import { chooseView, isCarView } from '@/lib/car-view'
import { INTERIOR_SHOTS } from '@/lib/guided-shots'
import { FILM_RATIO, keepPhoto, toFilmFrame } from '@/lib/film-frame.server'
import { readCarBox } from '@/lib/presentation-video/car-box.server'
import type { VideoFormat } from '@/lib/presentation-video/plan'
import { GeminiBlockedError, extendPhoto, swapBackground, describeRenderFailure, nearestAspectRatio, IMAGE_MODEL, type AspectRatio } from '@/lib/gemini'
import { endWithin, type WatchedRun } from '@/lib/watchdog'
import { CABIN_CHANGED, swapOutsideChecked } from '@/lib/cabin-check.server'
import { readCabinPose, solvePose, yawOfView } from '@/lib/cabin-pose.server'
import { decorFromCabin, frameOutside, horizonOf } from '@/lib/outside-view.server'
import { keepPaint } from '@/lib/paint-color.server'
import { protectVehicle, warmVehicleProtection, type VehicleProtectionResult } from '@/lib/vehicle-protection.server'
import { checkVehiclePhoto } from '@/lib/photo-check.server'
import { cropLetterbox } from '@/lib/letterbox.server'
import { uploadBase64WithFallback } from '@/lib/blob-storage'
import { deductCredits, refundCredits, requireCredits, getAvailableCredits, InsufficientCreditsError, type DeductResult } from '@/lib/credits'
import { trackServerEvent, captureServerException } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { isEmailVerified } from '@/lib/auth-guards'
import { isSuperuserAccount } from '@/lib/superusers'
import { sendWelcomeEmail, sendReviewRequestEmail, userLocale } from '@/lib/email'
import { MADE_PICTURES } from '@/lib/render-count'
import { trKey } from '@/i18n/tr-core'
import { base64PhotoType, InvalidImageError, type PhotoMimeType } from '@/lib/image-validation'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { isRenderId } from '@/lib/render-request'
import { settled } from '@/lib/stale-generations'
import { renderStatus } from '@/lib/render-status.server'
import { applyLogo, isLogoPlace, loadLogo, type LogoPlace } from '@/lib/logo-overlay.server'
import { logoPicture, putLogoOnWall } from '@/lib/logo-wall.server'

export const maxDuration = 300

const MAX_PHOTOS = 5
const MAX_CHARACTERISTICS_LENGTH = 1000
const FEATURE_KEY = 'imageGeneration'
const RENDER_FAILED_MESSAGE = "Le rendu a échoué, aucun crédit n'a été consommé. Veuillez réessayer."
const TIMEOUT_MESSAGE = "L'IA a mis trop de temps à répondre. Réessayez — votre crédit a été restitué."

// Every request ends before maxDuration (300 s), with the time to refund and record a failure:
// past WATCHDOG_MS a render is given up by the route itself rather than cut by the platform
// with its credit taken. Gemini gets at most GEMINI_TIMEOUT_MS (both tries), and always leaves
// STORE_MARGIN_MS to store the render.
const WATCHDOG_MS = 285_000
const GEMINI_TIMEOUT_MS = 200_000
const STORE_MARGIN_MS = 30_000

// The car photo's own frame, passed to Gemini so the render keeps it (see nearestAspectRatio).
// Undefined when the photo cannot be read here (HEIC on a sharp build without it): the model
// then picks the frame itself, as before.
async function photoSize(base64: string): Promise<{ width: number; height: number } | undefined> {
  try {
    const { width, height, orientation } = await sharp(Buffer.from(base64, 'base64')).metadata()
    // EXIF orientations 5-8 are rotated a quarter turn: the picture shows height x width.
    return orientation && orientation >= 5 ? { width: height, height: width } : { width, height }
  } catch {
    return undefined
  }
}
/** The dealer's own background photo (showroom, workshop) sent with the request instead of a preset. */
const CUSTOM_BACKGROUND = 'custom'
/** What the library shows for a render made on the dealer's own background. */
const CUSTOM_BACKGROUND_LABEL = 'Fond personnalisé'
/** A background photo is downscaled by the editor (2000 px); this bounds what a client can send. */
const MAX_BACKGROUND_BYTES = 6 * 1024 * 1024

interface ImagePayload {
  base64: string
  mimeType: string
  /** The step of the guided shoot the photo was taken at (car-view.ts); absent for an imported one. */
  view?: string
  /** For a guided photo of the inside: the view of the decor behind its glass (guided-shots.ts). */
  outside?: string
  /** For a guided photo of the inside: its step (« cockpit-conducteur »), kept for the video. */
  shot?: string
  /** The name the browser gave this render, so as to find it again (render-request.ts). */
  renderId?: string
}

interface SwapResult {
  index: number
  photoId?: string
  originalUrl?: string
  enhancedUrl?: string
  /** The side the car was photographed from, as the decor was chosen: the video sorts by it. */
  view?: string
  processingMs?: number
  /** For our own trials: the camera's angle measured on a photo of the inside (superusers only). */
  cabinPose?: object | null
  error?: string
  /** This very render is already under way, from a first request whose connection was lost. */
  pending?: boolean
  /** cabin_changed: already drawn twice, so the browser does not ask again on its own. */
  code?: 'insufficient_credits' | 'unsuitable_photo' | 'cabin_changed'
  /** Why a photo was set aside (code unsuitable_photo): no car on it, or an interior shot. */
  reason?: 'no_vehicle' | 'interior'
  /** HTTP status this photo's failure would have on its own (422 refused, 503 overloaded, 504 timeout). */
  status?: number
  available?: number
  required?: number
}

// The editor sends one request per photo (several photos in one body exceed Vercel's 4.5 Mo
// request limit), but the route still accepts up to MAX_PHOTOS. Each photo is charged on its
// own, and refunded if its render fails.
export async function POST(req: NextRequest) {
  const requestStart = Date.now()
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }
  const userId = session.user.id

  const body = (await req.json().catch(() => null)) ?? {}
  const { images, backgroundSlug, workspaceId, characteristics, customBackground, logo, decorInside, frame: askedFrame, vehicleId: askedVehicle } = body as {
    images: ImagePayload[]
    backgroundSlug: string
    workspaceId: string
    characteristics?: string
    customBackground?: ImagePayload
    logo?: { corner?: string }
    /** Photos of the inside get the decor behind their glass; otherwise they are set aside, free. */
    decorInside?: boolean
    /** The film these photos are for: the outside is rendered in its shape. */
    frame?: string
    /** The car of the stock these photos are of. */
    vehicleId?: string
  }
  const isCustom = backgroundSlug === CUSTOM_BACKGROUND
  const frame = typeof askedFrame === 'string' && Object.hasOwn(FILM_RATIO, askedFrame) ? askedFrame as VideoFormat : null

  if (!Array.isArray(images) || images.length === 0 || images.length > MAX_PHOTOS) {
    return NextResponse.json({ error: `Envoyez entre 1 et ${MAX_PHOTOS} photos.` }, { status: 400 })
  }
  // The photo's own place, made larger to fill the film: there is no film without a frame.
  const ownPlace = backgroundSlug === OWN_PLACE_SLUG && !!frame
  if (!backgroundSlug || (!isCustom && !ownPlace && !CAR_BACKGROUNDS.some(b => b.slug === backgroundSlug))) {
    return NextResponse.json({ error: 'Fond invalide.' }, { status: 400 })
  }
  if (characteristics != null && (typeof characteristics !== 'string' || characteristics.length > MAX_CHARACTERISTICS_LENGTH)) {
    return NextResponse.json({ error: trKey('Consigne trop longue : 1 000 caractères au plus.') }, { status: 400 })
  }
  let logoPlace: LogoPlace | null = null
  if (logo) {
    if (!isLogoPlace(logo.corner)) return NextResponse.json({ error: 'Position du logo invalide.' }, { status: 400 })
    logoPlace = logo.corner
  }
  if (!workspaceId) {
    return NextResponse.json({ error: 'workspaceId requis' }, { status: 400 })
  }

  // Each photo is retyped from its own bytes before anything is charged or stored, and so is the
  // dealer's own background photo.
  let photos: { base64: string; mimeType: PhotoMimeType }[]
  let ownBackground: { base64: string; mimeType: PhotoMimeType } | null = null
  // A decor that is not a 3D room goes the way of the dealer's own background: its picture from the
  // car's side when it was drawn from every side, else its one picture, and a logo on the wall hung
  // by the model (carBackgrounds.ts).
  const flatDecor = !isCustom && !ownPlace && !isModelledRoom(backgroundSlug)
  try {
    photos = images.map(image => ({ base64: image?.base64, mimeType: base64PhotoType(image?.base64) }))
    if (isCustom) {
      ownBackground = { base64: customBackground?.base64 as string, mimeType: base64PhotoType(customBackground?.base64, MAX_BACKGROUND_BYTES) }
    }
  } catch (err) {
    if (err instanceof InvalidImageError) return NextResponse.json({ error: err.message }, { status: 400 })
    throw err
  }

  // A phone screenshot's black bands are cut off first: the check, the render and its frame then
  // see the photo alone (letterbox.server.ts).
  photos = await Promise.all(photos.map(async p => (await cropLetterbox(p.base64)) ?? p))

  const [member, verified, isSuperuser] = await Promise.all([
    db.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: { workspace: { select: { plan: true } } },
    }),
    isEmailVerified(userId),
    isSuperuserAccount(session.user),
  ])
  if (!member) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })
  const vehicleId = await vehicleIn(workspaceId, askedVehicle)

  // The same render asked for again, its first answer lost on the way: told where it stands, never
  // charged twice.
  if (images.length === 1 && isRenderId(images[0].renderId)) {
    const row = () => db.photo.findFirst({ where: { id: images[0].renderId, workspaceId } })
    const known = renderStatus(await settled(await row(), row))
    if (known.state === 'processing') return NextResponse.json({ results: [{ index: 0, pending: true }] })
    if (known.state !== 'unknown') return NextResponse.json({ results: [known.result] })
  }

  // An unverified account gets exactly one free render — enough to
  // see the product work — then every further one needs a verified email. Bounds disposable-
  // email credit farming to one render per fake account.
  if (!verified) {
    const priorRenders = await db.creditTransaction.count({
      where: { workspaceId, featureKey: FEATURE_KEY, reason: 'ENHANCEMENT' },
    })
    if (priorRenders > 0 || images.length > 1) {
      return NextResponse.json(
        { error: 'email_not_verified', message: 'Vérifiez votre adresse e-mail pour générer un nouveau rendu.' },
        { status: 403 },
      )
    }
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'GEMINI_API_KEY absent' }, { status: 500 })

  // The logo comes from the workspace's brand kit, never from the request: checked before any
  // credit is taken, so asking for a logo without one costs nothing.
  let logoUrl: string | null = null
  if (logoPlace) {
    logoUrl = (await getDefaultBrandKit(workspaceId)).logoUrl
    if (!logoUrl) {
      return NextResponse.json({ error: 'no_logo', message: 'Ajoutez votre logo dans le kit de marque pour l\'afficher sur vos rendus.' }, { status: 400 })
    }
  }

  const analyticsIdentity = { userId, email: session.user.email ?? null, plan: member.workspace.plan, workspaceId }
  // Checking a photo is a paid call to the model: not for a balance that cannot follow.
  if (!isSuperuser) {
    try {
      await requireCredits(workspaceId, FEATURE_KEY)
    } catch (err) {
      // Anything else (feature turned off) is answered by the deduction below, as before.
      if (err instanceof InsufficientCreditsError) {
        const { available, required } = err
        trackServerEvent(ANALYTICS_EVENTS.OUT_OF_CREDITS, { ...analyticsIdentity, remainingCredits: available, featureKey: FEATURE_KEY, required, available })
        const results: SwapResult[] = images.map((_, index) => ({ index, error: 'Crédits insuffisants', code: 'insufficient_credits', available, required }))
        return NextResponse.json({ error: 'insufficient_credits', message: 'Crédits insuffisants', available, required, results }, { status: 402 })
      }
    }
  }

  const styleLabel = ownPlace ? OWN_PLACE : isCustom ? CUSTOM_BACKGROUND_LABEL : backgroundSlug
  // The GPU container wakes while Gemini draws, so its cold start is mostly hidden.
  if (images.some(i => !isCarView(i.outside))) warmVehicleProtection()
  // What the finished renders cost, in credits.
  let consumed = 0

  const results = await Promise.all(photos.map(async (image, index): Promise<SwapResult> => {
    // Before any credit: a photo with no vehicle in it is refused, not charged then rendered into
    // nonsense. Only a clear "no vehicle" refuses; an unanswered check lets the render go ahead.
    const photoCheck = await checkVehiclePhoto(apiKey, image.base64, {
      decorInside: decorInside === true,
      outside: decorInside === true && isCarView(images[index].outside) ? images[index].outside : undefined,
    })
    if (!photoCheck.ok) {
      return { index, error: photoCheck.message, code: 'unsuitable_photo', reason: photoCheck.reason, status: 422 }
    }
    // A preset decor goes as seen from the side the car is photographed from, so the car ends up
    // square to it (background-reference.server.ts); the dealer's own background goes as uploaded.
    const inside = !!photoCheck.inside
    const guidedView = images[index]?.view
    const view = inside ? photoCheck.view! : chooseView(isCarView(guidedView) ? guidedView : undefined, photoCheck.view)
    const flat = flatDecor ? await loadFlatDecor(backgroundSlug, view) : null
    const reference = ownBackground || flat || ownPlace ? null : await loadBackgroundReference(backgroundSlug, view)
    const background = ownBackground ?? flat ?? reference
    // A seamless studio has no wall to park the car square to: its prompt leaves walls out.
    const room = CAR_BACKGROUNDS.find(b => b.slug === backgroundSlug)?.seamless ? 'seamless' : 'walls'

    // Where the car is, to lay it in the film's frame and to hold its colour.
    const carBox = !inside ? readCarBox(apiKey, Buffer.from(image.base64, 'base64')) : null
    // Which way the camera looks in the cabin, measured while the credit is taken.
    const poseReading = inside && reference ? readCabinPose(apiKey, Buffer.from(image.base64, 'base64')) : null

    let deduction: DeductResult | null = null
    if (!isSuperuser) {
      try {
        deduction = await deductCredits(workspaceId, FEATURE_KEY)
      } catch (err) {
        if (err instanceof InsufficientCreditsError) {
          trackServerEvent(ANALYTICS_EVENTS.OUT_OF_CREDITS, {
            ...analyticsIdentity,
            remainingCredits: err.available,
            featureKey: FEATURE_KEY,
            required: err.required,
            available: err.available,
          })
          return { index, error: 'Crédits insuffisants', code: 'insufficient_credits', available: err.available, required: err.required }
        }
        captureServerException(err, userId)
        return { index, error: RENDER_FAILED_MESSAGE }
      }
    }

    // Only on the car seen from outside: on a wall behind the glass of a cabin it looked badly set in
    // (Antoine, 2026-12-27).
    const logoShown = !!logoUrl && !inside && !ownPlace

    const startMs = Date.now()
    let photoId: string | null = null
    // Set by whoever gives the credit back, before doing it: never twice.
    let refunded = false
    const giveBack = async (reason: string) => {
      if (!deduction || refunded) return
      refunded = true
      await refundCredits(workspaceId, deduction, { featureKey: FEATURE_KEY, photoId: photoId ?? undefined, notes: `Automatic refund: ${reason}` })
    }

    const run: WatchedRun = { finishing: false, abandoned: false }
    const work = async (): Promise<SwapResult> => {
      const renderId = images[index].renderId
      const photo = await db.photo.create({
        data: {
          ...(isRenderId(renderId) ? { id: renderId } : {}),
          workspaceId,
          vehicleId,
          originalUrl: 'car-direct-upload',
          status: 'PROCESSING',
          styleUsed: styleLabel,
          toolsUsed: ['gemini_background_swap', ...(inside ? ['interior'] : []), ...(isCustom ? ['custom_background'] : []), ...(logoShown ? [logoPlace === 'wall' ? 'logo_wall' : 'logo_overlay'] : [])],
          createdById: userId,
        },
      })
      photoId = photo.id
      // Linked at once, not after success: if the function is killed mid-render, the stale-render
      // cleanup (stale-generations.ts) reads from the ledger what this photo still owes.
      if (deduction) {
        await db.creditTransaction.updateMany({ where: { id: { in: deduction.transactionIds } }, data: { photoId: photo.id } })
      }

      const left = WATCHDOG_MS - (Date.now() - requestStart)
      const size = await photoSize(image.base64)
      const aspectRatio: AspectRatio | undefined = frame && !inside ? FILM_RATIO[frame] : size && nearestAspectRatio(size.width, size.height)
      // A logo on the wall hangs in the room before the model sees it, so that the car, the light and
      // the shadows fall right; a corner logo is added at the end.
      const wallLogo = logoUrl && logoShown && logoPlace === 'wall' ? await loadLogo(logoUrl) : null
      const reading = await poseReading
      const { pose, misfit } = solvePose(reading?.edges ?? [], reading?.yaw ?? yawOfView(view), horizonOf(photoCheck.band), size ?? { width: 4, height: 3 })
      const cabinPose = inside && reference ? { ...pose, read: reading?.yaw ?? null, careful: reading?.careful ?? null, edges: reading?.edges.length ?? 0, misfit } : null
      // The decor as this very camera would see it through the glass, the car parked square in it.
      const outside = inside && reference && size ? await decorFromCabin(backgroundSlug, pose, size) : null
      const roomSent = outside ? { base64: outside.toString('base64'), mimeType: 'image/jpeg' } : wallLogo && reference
        ? { base64: (await putLogoOnWall(Buffer.from(reference.base64, 'base64'), wallLogo, backgroundSlug, reference.view)).toString('base64'), mimeType: 'image/jpeg' }
        : inside && size && background
          // The dealer's own picture has one side only: just its horizon at the height of the windows.
          ? { base64: (await frameOutside(Buffer.from(background.base64, 'base64'), size, photoCheck.band)).toString('base64'), mimeType: 'image/jpeg' }
          : background
      const box = await carBox
      const canvas = frame && !inside ? await toFilmFrame(Buffer.from(image.base64, 'base64'), box, frame) : null
      const photoSent = canvas ? { data: canvas.image.toString('base64'), mimeType: 'image/jpeg' } : { data: image.base64, mimeType: image.mimeType }
      const decorSent = { data: roomSent?.base64 ?? '', mimeType: roomSent?.mimeType ?? '' }
      const callOptions = { aspectRatio, timeoutMs: Math.min(GEMINI_TIMEOUT_MS, left - STORE_MARGIN_MS) }
      const [swapped, originalUrl] = await Promise.all([
        ownPlace && canvas ? extendPhoto(apiKey, photoSent, callOptions) : inside ? swapOutsideChecked(photoCheck.band?.lowest, apiKey, photoSent, decorSent, characteristics, callOptions, room) : swapBackground(
          apiKey,
          photoSent,
          decorSent,
          characteristics,
          callOptions,
          room,
          wallLogo ? { image: { data: (await logoPicture(wallLogo)).toString('base64'), mimeType: 'image/png' }, kind: reference ? 'sign' : 'add' } : undefined,
          !!frame,
        ),
        uploadBase64WithFallback(image.base64, image.mimeType, `original-${photo.id}.jpg`),
      ])
      if (run.abandoned) return { index, error: RENDER_FAILED_MESSAGE }

      // The photographed car put back over Gemini's redraw (badges, wheels, plate), when the
      // GPU service is configured; otherwise, or on any refusal, the render as drawn.
      const raw = { data: Buffer.from(swapped.base64, 'base64'), mimeType: swapped.mimeType }
      // His own photo laid back over the larger one, or the colour of the car held to the photo's.
      const laid = ownPlace && canvas ? await keepPhoto(raw.data, canvas) : null
      const paint = inside || laid ? null : await keepPaint(Buffer.from(image.base64, 'base64'), box, raw, () => readCarBox(process.env.GEMINI_API_KEY ?? '', raw.data))
      const drawn = laid?.kept ? { data: laid.image, mimeType: 'image/jpeg' } : paint ? { data: paint.image, mimeType: paint.mimeType } : raw
      const protection: VehicleProtectionResult = inside || frame ? { image: drawn.data, mimeType: drawn.mimeType, protected: false, skipped: inside ? 'interior' : 'film_frame' } : await protectVehicle(
        Buffer.from(image.base64, 'base64'),
        drawn,
        { mimeType: image.mimeType, requests: characteristics, remainingMs: WATCHDOG_MS - (Date.now() - requestStart) - STORE_MARGIN_MS },
      )
      if (run.abandoned) return { index, error: RENDER_FAILED_MESSAGE }
      run.finishing = true

      // A logo in a corner goes on last, over the protected render, exactly as uploaded. A logo that
      // cannot be placed fails the render (and refunds it): the dealer asked for it.
      const final = logoUrl && logoShown && logoPlace && logoPlace !== 'wall'
        ? await applyLogo(protection.image.toString('base64'), logoUrl, logoPlace)
        : { base64: protection.image.toString('base64'), mimeType: protection.mimeType }
      const enhancedUrl = await uploadBase64WithFallback(final.base64, final.mimeType, `enhanced-${photo.id}.png`)
      const processingMs = Date.now() - startMs
      await db.photo.update({
        where: { id: photo.id },
        data: {
          originalUrl, enhancedUrl, thumbnailUrl: enhancedUrl, status: 'ENHANCED', processingMs,
          // How this render was made, to compare renders and diagnose a complaint later.
          generationInput: {
            imageModel: IMAGE_MODEL,
            backgroundSlug,
            customBackground: isCustom,
            // The side the room was sent from (a preset decor).
            roomView: inside ? null : ownPlace ? view : reference?.view ?? flat?.view ?? null,
            // A photo of the inside: the view of the decor behind its glass, and what the photo shows
            // (the step of the guided shoot), which the presentation video speaks of.
            ...(inside ? {
              interior: true, outsideView: reference?.view ?? null, cabinPose, outsideBand: photoCheck.band ? { ...photoCheck.band } : null,
              shot: INTERIOR_SHOTS.find(s => s.id === images[index]?.shot)?.id ?? null,
            } : {}),
            logoCorner: logoShown ? logoPlace : null,
            photoChecked: photoCheck.checked,
            aspectRatio: aspectRatio ?? null,
            filmFrame: inside ? null : frame,
            ...(laid ? { photoKept: laid.kept } : {}),
            ...(paint ? { paintDrift: paint.drift === null ? null : Math.round(paint.drift * 10) / 10, paintCorrected: paint.corrected } : {}),
            characteristics: characteristics?.trim() || null,
            vehicleProtection: protection.protected
              ? { protected: true, ...(protection.diagnostics ? { diagnostics: protection.diagnostics } : {}) }
              : { protected: false, skipped: protection.skipped ?? null, reason: protection.reason ?? null },
          },
        },
      })
      if (deduction) consumed += deduction.monthlySpent + deduction.bonusSpent
      return { index, photoId: photo.id, originalUrl, enhancedUrl, processingMs, ...(inside ? {} : { view }), ...(isSuperuser && cabinPose ? { cabinPose } : {}) }
    }

    const fail = async (err: unknown, message: string, status: number, reason: 'refused' | 'unavailable' | 'timeout' | 'error'): Promise<SwapResult> => {
      const detail = err instanceof Error ? err.message : String(err)
      console.error('[background-swap]', detail)
      if (reason === 'error') captureServerException(err, userId)
      if (photoId) {
        await db.photo.update({ where: { id: photoId }, data: { status: 'FAILED', errorMessage: detail.slice(0, 1000), generationInput: { failure: { message, status } } } })
          .catch(recordErr => console.error(`[background-swap] failed render ${photoId} not recorded:`, recordErr))
      }
      await giveBack(reason)
      trackServerEvent(ANALYTICS_EVENTS.RENDER_FAILED, {
        ...analyticsIdentity,
        remainingCredits: 0,
        featureKey: FEATURE_KEY,
        reason,
        refunded: !!deduction,
        processingMs: Date.now() - startMs,
      })
      // The detailed cause (often a raw Gemini response) stays in the Photo row and the logs.
      return { index, photoId: photoId ?? undefined, error: message, status }
    }

    try {
      const watched = await endWithin(work(), WATCHDOG_MS - (Date.now() - requestStart), run)
      if (watched.ended) return watched.value
      return await fail(new Error(`watchdog: no end after ${WATCHDOG_MS / 1000} s`), TIMEOUT_MESSAGE, 504, 'timeout')
    } catch (err) {
      // Both requests for one render at the same instant: the first has the row, this one gives its
      // credit back and lets the browser ask after it.
      if (!photoId && isRenderId(images[index].renderId) && (err as { code?: unknown })?.code === 'P2002') {
        await giveBack('duplicate request')
        return { index, pending: true }
      }
      const failure = describeRenderFailure(err)
      const failed = await fail(err, failure.message, failure.status, failure.reason)
      return err instanceof GeminiBlockedError && err.reason === CABIN_CHANGED ? { ...failed, code: 'cabin_changed' } : failed
    }
  }))

  const successes = results.filter(r => r.enhancedUrl)
  if (successes.length > 0) {
    const remainingCredits = isSuperuser ? 0 : (await getAvailableCredits(workspaceId)).total
    for (const r of successes) {
      trackServerEvent(ANALYTICS_EVENTS.IMAGE_GENERATED, { ...analyticsIdentity, remainingCredits, styleSlug: backgroundSlug, processingMs: r.processingMs })
    }
    if (!isSuperuser) {
      trackServerEvent(ANALYTICS_EVENTS.CREDITS_CONSUMED, { ...analyticsIdentity, remainingCredits, featureKey: FEATURE_KEY, amount: consumed })
    }

    // Counted after this request's renders are saved, so whichever request finishes the
    // workspace's first render sends the welcome email — the editor fires one request per
    // photo in parallel, and a count taken before rendering would have them all claim "first".
    // Erased renders count, or a customer back after a month would be welcomed again; photos kept as
    // they were taken do not (render-count.ts).
    const enhancedCount = await db.photo.count({ where: { workspaceId, ...MADE_PICTURES } })
    const email = session.user.email
    const name = session.user.name ?? email?.split('@')[0] ?? ''
    if (enhancedCount === successes.length) {
      trackServerEvent(ANALYTICS_EVENTS.FIRST_IMAGE_GENERATED, { ...analyticsIdentity, remainingCredits })
      if (email) after(async () => sendWelcomeEmail(email, name, successes[0].enhancedUrl, await userLocale(userId)))
    }
    // Ask for a review once the workspace has real usage behind it. The conditional
    // updateMany only claims while reviewRequestedAt is still null, so it sends at most once.
    if (enhancedCount >= 3 && email) {
      const claimed = await db.workspace.updateMany({
        where: { id: workspaceId, reviewRequestedAt: null },
        data: { reviewRequestedAt: new Date() },
      })
      if (claimed.count > 0) after(async () => sendReviewRequestEmail(email, { name: session.user?.name ?? undefined }, await userLocale(userId)))
    }
  }

  const insufficient = results.find(r => r.code === 'insufficient_credits')
  if (insufficient && successes.length === 0) {
    return NextResponse.json(
      { error: 'insufficient_credits', message: 'Crédits insuffisants', available: insufficient.available, required: insufficient.required, results },
      { status: 402 },
    )
  }

  return NextResponse.json({ results })
}
