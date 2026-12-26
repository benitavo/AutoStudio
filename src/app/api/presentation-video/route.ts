import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { trackServerEvent, captureServerException } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { decorName } from '@/lib/carBackgrounds'
import { isEmailVerified } from '@/lib/auth-guards'
import { uploadBuffer } from '@/lib/blob-storage'
import { deductCredits, FeatureDisabledError, getAvailableCredits, InsufficientCreditsError, refundCredits, type DeductResult } from '@/lib/credits'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isOwnBlobUrl, PRESENTATION_ORIGINAL } from '@/lib/photo-url'
import {
  isVideoFormat, isVideoRender, MAX_PHOTOS, MAX_SECONDS, MAX_TEXT_CHARS, MIN_PHOTOS,
  PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE, PRESENTATION_TOOL, textSeconds,
} from '@/lib/presentation-video/plan'
import { renderPresentationVideo } from '@/lib/presentation-video/render.server'
import { readVehicle } from '@/lib/presentation-video/vehicle-text.server'
import { readAloud, VoiceFailedError, VoiceTooLongError } from '@/lib/presentation-video/voice.server'
import { isRenderId } from '@/lib/render-request'
import { renderStatus } from '@/lib/render-status.server'
import { isSuperuserAccount } from '@/lib/superusers'
import { endWithin, type WatchedRun } from '@/lib/watchdog'

export const maxDuration = 300

// Under maxDuration, with the time left to refund (watchdog.ts). A video takes about half a minute.
const WATCHDOG_MS = 270_000
const FAILED_MESSAGE = trKey('La vidéo n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez.')
const TOO_LONG_MESSAGE = trKey('Lu à voix haute, ce texte dure plus de 18 secondes. Raccourcissez-le. Aucun crédit n’a été consommé.')
const NO_VOICE_MESSAGE = trKey('La voix n’a pas pu être créée, aucun crédit n’a été consommé. Réessayez, ou décochez « Voix ».')
/** What the library shows as the video's style. */
const STYLE_LABEL = trKey('Vidéo de présentation')

/** A render's file, from its row, never from the request: Blob, or the data URI kept without it. */
async function loadRender(url: string): Promise<Buffer> {
  if (url.startsWith('data:image/')) return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  if (!isOwnBlobUrl(url)) throw new Error('render not on our storage')
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`render unreachable (${res.status})`)
  return Buffer.from(await res.arrayBuffer())
}

// Without a Blob store (local development) the file is kept in the row, as the renders are. In
// production a storage failure fails the video, and refunds it: several megabytes have no place there.
async function store(file: Buffer, mimeType: string, name: string): Promise<string> {
  if (!process.env.BLOB_READ_WRITE_TOKEN && process.env.NODE_ENV !== 'production') return `data:${mimeType};base64,${file.toString('base64')}`
  return uploadBuffer(file, mimeType, name)
}

// Answers in the shape of /api/background-swap ({ results: [one] }), so that a phone whose
// connection drops finds its video again the same way (render-request.ts).
export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const userId = session.user.id

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const refuse = (error: string) => NextResponse.json({ error }, { status: 400 })
  const { photoIds, format, renderId } = body ?? {}
  if (!Array.isArray(photoIds) || !photoIds.every(id => typeof id === 'string') || new Set(photoIds).size !== photoIds.length
    || photoIds.length < MIN_PHOTOS || photoIds.length > MAX_PHOTOS) {
    return refuse(trKey('Choisissez entre 1 et 7 photos.'))
  }
  if (!isVideoFormat(format)) return refuse(trKey('Format de vidéo invalide.'))
  if (!isRenderId(renderId)) return refuse(trKey('Demande invalide. Rechargez la page.'))
  const withText = body?.text !== undefined
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (withText && !text) return refuse(trKey('Écrivez le texte de la vidéo, ou retirez cette option.'))
  if (text.length > MAX_TEXT_CHARS || textSeconds(text) > MAX_SECONDS) return refuse(trKey('Ce texte dure plus de 18 secondes. Raccourcissez-le.'))
  // On unless turned off: a page opened before the choice existed gets the music too.
  const music = body?.music !== false
  const voice = withText && body?.voice !== false
  const vehicle = withText ? readVehicle(body?.vehicle) : null

  const found = await db.photo.findMany({
    where: { id: { in: photoIds }, status: 'ENHANCED', workspace: { members: { some: { userId } } } },
    select: { id: true, workspaceId: true, enhancedUrl: true, toolsUsed: true, styleUsed: true },
  })
  const photos = (photoIds as string[]).flatMap(id => found.find(p => p.id === id && p.enhancedUrl && !isVideoRender(p.toolsUsed)) ?? [])
  if (photos.length !== photoIds.length || new Set(photos.map(p => p.workspaceId)).size !== 1) {
    return NextResponse.json({ error: trKey('Une de ces photos n’est plus disponible. Rechargez la page.') }, { status: 404 })
  }
  // One place, several angles: the car never jumps from one decor to another.
  if (new Set(photos.map(p => decorName(p.styleUsed))).size > 1) return refuse(trKey('Choisissez des photos prises dans le même décor.'))
  const { workspaceId } = photos[0]

  // The same video asked for again, its first answer lost on the way: never made nor paid twice.
  const known = renderStatus(await db.photo.findFirst({ where: { id: renderId, workspaceId } }))
  if (known.state === 'processing') return NextResponse.json({ results: [{ pending: true }] })
  if (known.state !== 'unknown') return NextResponse.json({ results: [known.result] })

  const [verified, isSuperuser, workspace] = await Promise.all([
    isEmailVerified(userId),
    isSuperuserAccount(session.user),
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { plan: true } }),
  ])
  if (!verified) {
    return NextResponse.json({ error: 'email_not_verified', message: trKey('Vérifiez votre adresse e-mail pour créer une vidéo.') }, { status: 403 })
  }

  const analytics = { userId, email: session.user.email ?? null, plan: workspace.plan, workspaceId }
  let deduction: DeductResult | null = null
  if (!isSuperuser) {
    try {
      deduction = await deductCredits(workspaceId, PRESENTATION_FEATURE, { withFeatures: withText ? [PRESENTATION_TEXT_FEATURE] : [] })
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
      data: { id: renderId, workspaceId, originalUrl: PRESENTATION_ORIGINAL, status: 'PROCESSING', styleUsed: STYLE_LABEL, toolsUsed: [PRESENTATION_TOOL], createdById: userId },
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

  const work = async () => {
    // Linked at once: a function killed on the way is refunded from the ledger (stale-generations.ts).
    if (deduction) await db.creditTransaction.updateMany({ where: { id: { in: deduction.transactionIds } }, data: { photoId: renderId } })
    const [images, spoken] = await Promise.all([
      Promise.all(photos.map(p => loadRender(p.enhancedUrl!))),
      voice ? readAloud(process.env.GEMINI_API_KEY ?? '', text) : undefined,
    ])
    const film = await renderPresentationVideo({
      photos: images,
      format,
      text,
      music,
      voice: spoken,
      title: vehicle ? `${vehicle.make} ${vehicle.model} · ${vehicle.year}` : undefined,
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
        generationInput: { photoIds: photos.map(p => p.id), format, seconds: film.timeline.seconds, text: text || null, music, voice, vehicle: vehicle ? { ...vehicle } : null },
      },
    })
    return { photoId: renderId, enhancedUrl, processingMs }
  }

  const fail = async (err: unknown, reason: 'timeout' | 'error', status: number) => {
    const message = err instanceof VoiceTooLongError ? TOO_LONG_MESSAGE : err instanceof VoiceFailedError ? NO_VOICE_MESSAGE : FAILED_MESSAGE
    stop.abort()
    const detail = err instanceof Error ? err.message : String(err)
    console.error('[presentation-video]', detail)
    if (reason === 'error') captureServerException(err, userId)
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
    if (deduction) {
      trackServerEvent(ANALYTICS_EVENTS.CREDITS_CONSUMED, { ...analytics, remainingCredits: credits ?? 0, featureKey: PRESENTATION_FEATURE, amount: deduction.monthlySpent + deduction.bonusSpent })
    }
    return NextResponse.json({ results: [watched.value], credits })
  } catch (err) {
    return await fail(err, 'error', 500)
  }
}
