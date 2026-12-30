import { NextRequest, NextResponse } from 'next/server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { isSuperuserAccount } from '@/lib/superusers'
import { retouchImage, describeRenderFailure, IMAGE_MODEL } from '@/lib/gemini'
import { endWithin, type WatchedRun } from '@/lib/watchdog'
import { uploadBase64WithFallback } from '@/lib/blob-storage'
import { deductCredits, refundCredits, getAvailableCredits, InsufficientCreditsError } from '@/lib/credits'
import { trackServerEvent, captureServerException } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { trKey } from '@/i18n/tr-core'
import { COVER_INSTRUCTION } from '@/lib/carPrompts'
import type { Prisma } from '@/generated/prisma/client'
import { COVER_TOOL, isInsidePicture, isVideoRender } from '@/lib/presentation-video/plan'
import { isEmailVerified } from '@/lib/auth-guards'
import { isOwnBlobUrl } from '@/lib/photo-url'
import { base64PhotoType, sniffImageType, InvalidImageError, MAX_UPLOAD_BYTES } from '@/lib/image-validation'

// 300 s like the render, not 120: Gemini overloads answer after two minutes, and a function cut
// by the platform never reaches the refund below. The route ends itself first (WATCHDOG_MS).
export const maxDuration = 300
const WATCHDOG_MS = 285_000
const GEMINI_TIMEOUT_MS = 200_000
const STORE_MARGIN_MS = 30_000

const FEATURE_KEY = 'imageRetouch'
/** What the library shows of a cover. */
const COVER_STYLE = trKey('Couverture de vidéo')
const MAX_INSTRUCTION_LENGTH = 1000

export async function POST(req: NextRequest) {
  const requestStart = Date.now()
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  const body = await req.json()
  const { imageData, imageUrl, instruction: asked, workspaceId, styleSlug, cover, photoId } = body as {
    imageData?: string
    imageUrl?: string
    instruction?: string
    /** The scene of a video's cover rather than a change the dealer describes. */
    cover?: boolean
    /** One of the workspace's own pictures, instead of its file or address. */
    photoId?: string
    workspaceId: string
    styleSlug?: string
  }

  const instruction = cover === true ? COVER_INSTRUCTION : typeof asked === 'string' ? asked : ''

  if ((!imageData && !imageUrl && typeof photoId !== 'string') || !workspaceId || !instruction?.trim()) {
    return NextResponse.json({ error: 'imageData (ou imageUrl), workspaceId et instruction sont requis' }, { status: 400 })
  }
  if (instruction.length > MAX_INSTRUCTION_LENGTH) {
    return NextResponse.json({ error: `Instruction trop longue (${MAX_INSTRUCTION_LENGTH} caractères max).` }, { status: 400 })
  }

  const isSuperuser = await isSuperuserAccount(session.user)

  const member = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: session.user.id } },
    include: { workspace: { select: { plan: true } } },
  })

  if (!member) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

  // Retouching only ever applies to a photo from a prior generation, so an unverified
  // account has already used its one free generate by the time it could reach this route.
  if (!(await isEmailVerified(session.user.id))) {
    return NextResponse.json(
      { error: 'email_not_verified', message: 'Vérifiez votre adresse e-mail pour retoucher un rendu.' },
      { status: 403 },
    )
  }

  // The photo being retouched is normally a hosted Vercel Blob URL by this point (that's the
  // whole point of the Blob migration), not a base64 data: URI — fetching it server-side keeps
  // the request body tiny regardless of the image's size, instead of asking the client to
  // download and re-upload it as base64 (which is exactly the payload-size trap the upload flow
  // itself was just fixed for). The URL is only fetched when it is one of this workspace's own
  // renders on Blob, so the route can't be used to make the server request any other address.
  let resolvedImageData: string
  let resolvedMimeType: string
  let reusableOriginalUrl: string | null = null
  // The retouch of a car's picture stays with the car.
  let vehicleId: string | null = null
  // What the picture shows stays known: the video orders by it (its decor, its side, inside or not).
  let source: { styleUsed: string | null; inside: boolean; view: Record<string, unknown> } | null = null

  try {
    const known = typeof photoId === 'string'
      ? await db.photo.findFirst({ where: { id: photoId, workspaceId, status: 'ENHANCED' }, select: { enhancedUrl: true, vehicleId: true, styleUsed: true, toolsUsed: true, generationInput: true } }) : null
    if (typeof photoId === 'string' && (!known?.enhancedUrl || isVideoRender(known.toolsUsed))) {
      return NextResponse.json({ error: 'Ce rendu est introuvable dans votre espace.' }, { status: 400 })
    }
    if (known) {
      const { roomView, shot } = (known.generationInput ?? {}) as { roomView?: unknown; shot?: unknown }
      source = { styleUsed: known.styleUsed, inside: isInsidePicture(known.toolsUsed), view: { ...(typeof roomView === 'string' ? { roomView } : {}), ...(typeof shot === 'string' ? { shot } : {}) } }
      if (cover !== true) vehicleId = known.vehicleId
    }
    const address = known?.enhancedUrl ?? imageUrl
    if (known?.enhancedUrl?.startsWith('data:image/')) {
      // Kept in the row where there is no Blob store (local development).
      resolvedImageData = known.enhancedUrl.slice(known.enhancedUrl.indexOf(',') + 1)
      resolvedMimeType = base64PhotoType(resolvedImageData)
    } else if (imageData) {
      resolvedImageData = imageData
      resolvedMimeType = base64PhotoType(imageData)
    } else {
      const ownPhoto = known ? isOwnBlobUrl(address) && { vehicleId: known.vehicleId } : isOwnBlobUrl(imageUrl) && await db.photo.findFirst({
        where: { workspaceId, OR: [{ enhancedUrl: imageUrl }, { originalUrl: imageUrl }] },
        select: { id: true, vehicleId: true },
      })
      if (!ownPhoto) {
        return NextResponse.json({ error: 'Ce rendu est introuvable dans votre espace.' }, { status: 400 })
      }
      // A cover is no picture of the car for its buyers: it stays out of its sheet.
      if (cover !== true) vehicleId = ownPhoto.vehicleId
      // Nothing is paid yet: a storage that hangs must not hold the request to its last second.
      const imgRes = await fetch(address!, { signal: AbortSignal.timeout(20_000) }).catch(() => null)
      const declaredLength = Number(imgRes?.headers.get('content-length') ?? 0)
      if (!imgRes?.ok || declaredLength > MAX_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'Impossible de récupérer le rendu à retoucher.' }, { status: 400 })
      }
      const buffer = Buffer.from(await imgRes.arrayBuffer().catch(() => new ArrayBuffer(0)))
      const sniffed = buffer.length <= MAX_UPLOAD_BYTES ? sniffImageType(buffer) : null
      if (!sniffed) {
        return NextResponse.json({ error: 'Impossible de récupérer le rendu à retoucher.' }, { status: 400 })
      }
      resolvedImageData = buffer.toString('base64')
      resolvedMimeType = sniffed
      reusableOriginalUrl = address!
    }
  } catch (err) {
    if (err instanceof InvalidImageError) return NextResponse.json({ error: err.message }, { status: 400 })
    throw err
  }

  const analyticsIdentity = { userId: session.user.id, email: session.user.email ?? null, plan: member.workspace.plan, workspaceId }

  let deduction: Awaited<ReturnType<typeof deductCredits>> | null = null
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
        return NextResponse.json(
          { error: 'insufficient_credits', message: 'Crédits insuffisants', available: err.available, required: err.required },
          { status: 402 },
        )
      }
      throw err
    }
  }

  const photo = await db.photo.create({
    data: {
      workspaceId,
      vehicleId,
      originalUrl: 'car-retouche',
      status: 'PROCESSING',
      styleUsed: cover === true ? COVER_STYLE : source?.styleUsed ?? styleSlug,
      toolsUsed: cover === true ? [COVER_TOOL] : ['gemini_image_retouch', ...(source?.inside ? ['interior'] : [])],
      createdById: session.user.id,
    },
  }).catch(async err => {
    // No row, so nothing else would ever give this credit back (stale-generations.ts reads rows).
    if (deduction) await refundCredits(workspaceId, deduction, { featureKey: FEATURE_KEY, notes: 'Automatic refund: not started' })
    throw err
  })
  // Linked at once: if the function is killed anyway, stale-generations.ts refunds from the ledger.
  if (deduction) {
    await db.creditTransaction.updateMany({ where: { id: { in: deduction.transactionIds } }, data: { photoId: photo.id } })
  }

  const startMs = Date.now()
  const run: WatchedRun = { finishing: false, abandoned: false }

  const work = async () => {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) throw new Error('GEMINI_API_KEY absent')
    const left = WATCHDOG_MS - (Date.now() - requestStart)

    // reusableOriginalUrl means the "before" image was already a hosted Blob URL — reuse it
    // instead of re-uploading a byte-identical duplicate copy under a new name.
    const [retouched, originalUrl] = await Promise.all([
      retouchImage(apiKey, resolvedImageData, resolvedMimeType, instruction.trim(), {
        timeoutMs: Math.min(GEMINI_TIMEOUT_MS, left - STORE_MARGIN_MS),
      }),
      reusableOriginalUrl
        ? Promise.resolve(reusableOriginalUrl)
        : uploadBase64WithFallback(resolvedImageData, resolvedMimeType, `original-${photo.id}.png`),
    ])
    if (run.abandoned) return null
    run.finishing = true

    const enhancedUrl = await uploadBase64WithFallback(retouched.base64, retouched.mimeType, `enhanced-${photo.id}.png`)
    const processingMs = Date.now() - startMs
    await db.photo.update({
      where: { id: photo.id },
      data: {
        originalUrl, enhancedUrl, thumbnailUrl: enhancedUrl, status: 'ENHANCED', processingMs,
        generationInput: { imageModel: IMAGE_MODEL, instruction: instruction.trim(), ...(cover === true ? {} : source?.view) } as Prisma.InputJsonObject,
      },
    })
    return { originalUrl, enhancedUrl, processingMs }
  }

  const fail = async (err: unknown) => {
    const failure = describeRenderFailure(err)
    const msg = err instanceof Error ? err.message : 'Erreur inconnue'
    console.error('[retouch]', msg)
    if (failure.reason === 'error') captureServerException(err, session.user!.id)
    await db.photo.update({ where: { id: photo.id }, data: { status: 'FAILED', errorMessage: msg.slice(0, 1000) } })
      .catch(recordErr => console.error(`[retouch] failed retouch ${photo.id} not recorded:`, recordErr))
    if (deduction) {
      await refundCredits(workspaceId, deduction, { featureKey: FEATURE_KEY, photoId: photo.id, notes: `Automatic refund: ${failure.reason}` })
    }
    trackServerEvent(ANALYTICS_EVENTS.RENDER_FAILED, {
      ...analyticsIdentity,
      remainingCredits: 0,
      featureKey: FEATURE_KEY,
      reason: failure.reason,
      refunded: !!deduction,
      processingMs: Date.now() - startMs,
    })
    // The detailed cause (often a raw Gemini response) stays in the Photo row and the logs.
    return NextResponse.json({ error: failure.message, reason: failure.reason }, { status: failure.status })
  }

  let done: Awaited<ReturnType<typeof work>>
  try {
    const watched = await endWithin(work(), WATCHDOG_MS - (Date.now() - requestStart), run)
    if (!watched.ended) {
      return await fail(Object.assign(new Error(`watchdog: no end after ${WATCHDOG_MS / 1000} s`), { name: 'TimeoutError' }))
    }
    done = watched.value
  } catch (err) {
    return await fail(err)
  }
  if (!done) return await fail(Object.assign(new Error('abandoned'), { name: 'TimeoutError' }))

  const { originalUrl, enhancedUrl, processingMs } = done
  console.log(`[retouch] done in ${processingMs}ms`)
  const credits = isSuperuser ? null : await getAvailableCredits(workspaceId)
  const remainingCredits = credits?.total ?? 0

  trackServerEvent(ANALYTICS_EVENTS.IMAGE_RETOUCHED, { ...analyticsIdentity, remainingCredits, processingMs })
  if (deduction) {
    trackServerEvent(ANALYTICS_EVENTS.CREDITS_CONSUMED, {
      ...analyticsIdentity, remainingCredits, featureKey: FEATURE_KEY, amount: deduction.monthlySpent + deduction.bonusSpent,
    })
  }

  return NextResponse.json({ photoId: photo.id, originalUrl, enhancedUrl, processingMs, credits })
}
