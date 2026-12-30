import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { trKey } from '@/i18n/tr-core'
import { uploadBuffer } from '@/lib/blob-storage'
import { db } from '@/lib/db'
import { vehicleIn } from '@/lib/vehicles.server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { INTERIOR_SHOTS } from '@/lib/guided-shots'
import { base64PhotoType, InvalidImageError, MAX_UPLOAD_BYTES } from '@/lib/image-validation'
import { INTERIOR_PHOTO_ORIGINAL, KEPT_PHOTO_ORIGINAL } from '@/lib/photo-url'
import { isCarView } from '@/lib/car-view'
import { checkVehiclePhoto } from '@/lib/photo-check.server'
import { INTERIOR_PHOTO_TOOL, isInteriorPhoto, ORIGINAL_PHOTO_TOOL } from '@/lib/presentation-video/plan'
import { DAY, checkRateLimit, tooManyRequests } from '@/lib/rate-limit'
import { isRenderId } from '@/lib/render-request'

export const maxDuration = 60

/** A dealer's day of cars, and more: the bound is there so that this is not free storage. */
const DAILY_PHOTOS = 200
/** What the library shows as its style. */
const STYLE_LABEL = trKey('Photo d’intérieur')
/** A photo of the outside with its own background, for the full-screen film (`outside` in the request):
 *  to the video, « Photo d’origine » is a decor like another, so it is never mixed with a rendered one. */
const OUTSIDE_LABEL = trKey('Photo d’origine')
/** As large as the video ever shows it, closely framed. */
const MAX_SIDE = 2000

// A photo of the inside kept as it is (dials, console: nothing of the outside to change), for the
// presentation video. Only with the dealer's agreement, asked in the editor; no credit. The photo
// goes where a render goes (enhancedUrl), so it is erased after 30 days like one
// (cron/purge-expired-renders), and its row says what it shows (generationInput.shot).
export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const userId = session.user.id

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const { workspaceId, image, shot, renderId, vehicleId } = body ?? {}
  let outside = body?.outside === true
  if (typeof workspaceId !== 'string' || !isRenderId(renderId)) return NextResponse.json({ error: trKey('Demande invalide. Rechargez la page.') }, { status: 400 })
  const base64 = (image as { base64?: unknown } | null)?.base64
  let file: Buffer
  try {
    base64PhotoType(base64, MAX_UPLOAD_BYTES)
    file = Buffer.from(base64 as string, 'base64')
  } catch (err) {
    return NextResponse.json({ error: err instanceof InvalidImageError ? err.message : trKey('Image invalide.') }, { status: 400 })
  }
  let view = outside ? (isCarView(shot) ? shot : null) : INTERIOR_SHOTS.find(s => s.id === shot)?.id ?? null

  const member = await db.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId } }, select: { userId: true } })
  if (!member) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

  // Kept once only, even when the answer was lost on the way and the photo is sent again.
  const kept = await db.photo.findFirst({ where: { id: renderId, workspaceId }, select: { id: true, enhancedUrl: true, thumbnailUrl: true, toolsUsed: true, generationInput: true } })
  if (kept?.enhancedUrl) {
    const input = (kept.generationInput ?? {}) as { roomView?: string | null; shot?: string | null }
    return NextResponse.json({ photoId: kept.id, url: kept.thumbnailUrl ?? kept.enhancedUrl, interior: isInteriorPhoto(kept.toolsUsed), view: input.roomView ?? input.shot ?? null })
  }
  if (!(await checkRateLimit(`interior-photo:${userId}`, DAILY_PHOTOS, DAY))) return tooManyRequests(trKey('Limite quotidienne atteinte. Réessayez demain.'))

  // Put in the film without the guided shoot: the same reading as before a render says which side of
  // the car it shows, or that it is the inside. Unread, it is kept all the same.
  if (outside && !view && process.env.GEMINI_API_KEY) {
    const read = await checkVehiclePhoto(process.env.GEMINI_API_KEY, base64 as string)
    if (!read.ok && read.reason === 'no_vehicle') return NextResponse.json({ error: trKey('Aucun véhicule n’a été reconnu sur cette photo. Importez une photo où la voiture est bien visible.') }, { status: 422 })
    if (!read.ok) outside = false
    else view = read.view
  }

  let photo: { data: Buffer; width: number; height: number }
  let thumbnail: Buffer
  try {
    // Re-encoded from its pixels: what is stored is a picture, whatever the file held besides.
    const { data, info } = await sharp(file).rotate().resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb').jpeg({ quality: 88, mozjpeg: true }).toBuffer({ resolveWithObject: true })
    photo = { data, width: info.width, height: info.height }
    thumbnail = await sharp(data).resize(640, 640, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer()
  } catch {
    return NextResponse.json({ error: trKey('Cette photo n’a pas pu être lue. Essayez une autre photo.') }, { status: 422 })
  }

  // Without a Blob store (local development) the file is kept in the row, as the renders are.
  const store = (buffer: Buffer, name: string) => !process.env.BLOB_READ_WRITE_TOKEN && process.env.NODE_ENV !== 'production'
    ? Promise.resolve(`data:image/jpeg;base64,${buffer.toString('base64')}`)
    : uploadBuffer(buffer, 'image/jpeg', name)
  let urls: [string, string]
  try {
    urls = await Promise.all([store(photo.data, `interieur-${renderId}.jpg`), store(thumbnail, `interieur-${renderId}-mini.jpg`)])
  } catch (err) {
    console.error('[photos/interior] storage failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: trKey('La photo n’a pas pu être enregistrée. Réessayez.') }, { status: 502 })
  }

  try {
    await db.photo.create({
      data: {
        id: renderId,
        workspaceId,
        vehicleId: await vehicleIn(workspaceId, vehicleId),
        originalUrl: outside ? KEPT_PHOTO_ORIGINAL : INTERIOR_PHOTO_ORIGINAL,
        enhancedUrl: urls[0],
        thumbnailUrl: urls[1],
        status: 'ENHANCED',
        styleUsed: outside ? OUTSIDE_LABEL : STYLE_LABEL,
        toolsUsed: [outside ? ORIGINAL_PHOTO_TOOL : INTERIOR_PHOTO_TOOL],
        createdById: userId,
        width: photo.width,
        height: photo.height,
        sizeBytes: photo.data.length,
        generationInput: outside ? { asIs: true, roomView: view } : { interior: true, asIs: true, shot: view },
      },
    })
  } catch (err) {
    // The same photo, sent twice at the same instant: the first one has the row.
    if ((err as { code?: unknown })?.code !== 'P2002') throw err
  }
  return NextResponse.json({ photoId: renderId, url: urls[1], interior: !outside, view })
}
