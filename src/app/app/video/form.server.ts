import { redirect } from 'next/navigation'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { getAvailableCredits } from '@/lib/credits'
import { decorName } from '@/lib/carBackgrounds'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { videoInput } from '@/lib/presentation-video/correction'
import { correctable } from '@/lib/presentation-video/correction.server'
import { DEFAULT_CAMERA, isCameraStyle, isCoverPicture, isInsidePicture, isVideoFormat, isVideoRender, PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE } from '@/lib/presentation-video/plan'
import { isVideoView } from '@/lib/presentation-video/scenario'
import { getAiFeature } from '@/lib/pricing'
import { isSuperuserAccount } from '@/lib/superusers'
import { getTr } from '@/i18n/tr.server'
import { carTitle, formatMileage } from '@/lib/vehicles'
import { ensureWorkspaceId } from '@/lib/workspace'
import type { SourcePhoto } from './VideoClient'
import { isFilmLength, isMusicLevel, readCover, readSettings } from '@/lib/presentation-video/signature'
import { DEFAULT_MUSIC, isMusicId } from '@/lib/presentation-video/music'
import { DEFAULT_VOICE, isVoiceId } from '@/lib/presentation-video/voices'

const SHOWN = 60

export type VideoQuery = Promise<{ photos?: string | string[]; vehicle?: string | string[]; correct?: string | string[]; goal?: string | string[]; simple?: string | string[] }>

/** The same question put to another address. */
export function queryOf(query: Awaited<VideoQuery>): string {
  const kept = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (typeof v === 'string' && v ? [[k, v]] : [])))
  return kept.size ? `?${kept}` : ''
}

/** What both forms of the video open with: the report's (VideoClient) and the guided one (studio). */
export async function loadVideoForm(searchParams: VideoQuery) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')
  const workspaceId = session.user.workspaceId ?? await ensureWorkspaceId(session.user.id, session.user.name)

  const query = await searchParams
  const one = (v: string | string[] | undefined) => (typeof v === 'string' && v ? v : null)
  // A finished video opened again to correct it, and the car of the stock it is of.
  const corrected = one(query.correct) ? await db.photo.findFirst({ where: { id: one(query.correct)!, workspaceId, status: 'ENHANCED' }, select: { id: true, vehicleId: true, generationInput: true } }) : null
  const allowed = corrected && await correctable(corrected.id, workspaceId)
  const carId = corrected?.vehicleId ?? one(query.vehicle)
  const car = carId ? await db.vehicle.findFirst({ where: { id: carId, workspaceId } }) : null
  const input = videoInput(corrected?.generationInput)

  const asked = corrected ? input.photoIds ?? [] : String(query.photos ?? '').split(',').filter(Boolean).slice(0, 20)
  const select = { id: true, enhancedUrl: true, thumbnailUrl: true, styleUsed: true, toolsUsed: true, generationInput: true }
  const coverId = readCover(input.cover)?.photoId
  const [recent, chosen, film, text, image, retouch, coverRow, credits, unlimited, kit] = await Promise.all([
    db.photo.findMany({ where: { workspaceId, status: 'ENHANCED', enhancedUrl: { not: null }, ...(car ? { vehicleId: car.id } : {}) }, orderBy: { createdAt: 'desc' }, take: SHOWN, select }),
    // Picked in the library or the editor, maybe older than the latest ones.
    asked.length ? db.photo.findMany({ where: { workspaceId, status: 'ENHANCED', enhancedUrl: { not: null }, id: { in: asked } }, select }) : [],
    getAiFeature(PRESENTATION_FEATURE),
    getAiFeature(PRESENTATION_TEXT_FEATURE),
    getAiFeature('imageGeneration'),
    getAiFeature('imageRetouch'),
    // A cover drawn for the video is not one of its pictures.
    coverId && !asked.includes(coverId) ? db.photo.findFirst({ where: { id: coverId, workspaceId, status: 'ENHANCED', enhancedUrl: { not: null } }, select }) : null,
    getAvailableCredits(workspaceId),
    isSuperuserAccount(session.user),
    getDefaultBrandKit(workspaceId),
  ])

  const seen = new Set<string>()
  const photos: SourcePhoto[] = [...recent, ...chosen]
    .filter(p => !isVideoRender(p.toolsUsed) && !isCoverPicture(p.toolsUsed) && !seen.has(p.id) && seen.add(p.id))
    .map(p => {
      const kind = isInsidePicture(p.toolsUsed) ? 'interior' : 'exterior'
      const input = (p.generationInput ?? {}) as { roomView?: unknown; shot?: unknown }
      const view = kind === 'exterior' ? input.roomView : input.shot
      return {
        id: p.id,
        url: p.thumbnailUrl ?? p.enhancedUrl!,
        ...(p.thumbnailUrl && p.thumbnailUrl !== p.enhancedUrl ? { full: p.enhancedUrl! } : {}),
        view: isVideoView(view, kind) ? view : null,
        kind,
        decor: kind === 'exterior' ? decorName(p.styleUsed) : null,
      }
    })

  const tr = await getTr()
  const kept = (input.lines ?? []).filter(l => photos.some(p => p.id === l.photoId))
  return {
    // Another car or another video is another form: nothing carries over.
    key: corrected?.id ?? car?.id ?? 'new',
    template: input.template,
    // For the studio alone, which takes the photos in itself.
    studio: { workspaceId, logoUrl: kit.logoUrl ?? null, imageCost: image?.creditCost ?? 1, imageEnabled: image?.enabled !== false, retouchCost: retouch?.creditCost ?? 1, retouchEnabled: retouch?.enabled !== false },
    props: {
      vehicle: car && car.make && car.model && car.year ? {
        id: car.id, title: `${carTitle(car)} ${car.year}`, make: car.make, model: car.model, year: car.year,
        engine: car.engine ?? '', mileage: car.mileage === null ? '' : formatMileage(car.mileage, tr), highlights: car.highlights ?? '',
        price: car.price === null ? '' : String(Math.round(Number(car.price))),
      } : null,
      correction: corrected && allowed && kept.length ? {
        state: { videoId: corrected.id, photoIds: allowed.root.photoIds ?? [], textPaid: allowed.textPaid, left: allowed.left },
        lines: kept.map(l => ({ photoId: l.photoId, view: l.view, kind: l.kind, text: (l.sentences ?? []).join(' '), settings: readSettings(l.settings) })),
        decor: photos.find(p => p.decor && kept.some(l => l.photoId === p.id))?.decor ?? null,
        format: isVideoFormat(input.format) ? input.format : 'vertical' as const,
        withText: kept.some(l => l.sentences?.length),
        music: input.music !== false,
        voice: input.voice !== false,
        camera: isCameraStyle(input.camera) ? input.camera : DEFAULT_CAMERA,
        car: (input.vehicle ?? {}) as Record<string, string>,
        captions: input.captions !== false,
        showMileage: input.showMileage !== false,
        sheet: input.sheet !== false,
        price: input.price ? String(input.price) : '',
        length: isFilmLength(input.length) ? input.length : 'auto' as const,
        voiceId: isVoiceId(input.voiceId) ? input.voiceId : DEFAULT_VOICE,
        musicLevel: isMusicLevel(input.musicLevel) ? input.musicLevel : 'normale' as const,
        cover: readCover(input.cover),
        coverScene: coverRow && isCoverPicture(coverRow.toolsUsed) ? { id: coverRow.id, url: coverRow.enhancedUrl! } : null,
        musicId: isMusicId(input.musicId) ? input.musicId : DEFAULT_MUSIC,
        brand: input.brand !== false,
      } : null,
      userId: session.user.id,
      photos,
      initialSelection: (car && !asked.length ? photos.map(p => p.id).reverse() : asked).filter(id => photos.some(p => p.id === id)),
      costs: { video: film?.creditCost ?? 5, text: text?.creditCost ?? 1 },
      enabled: film?.enabled !== false,
      textEnabled: text?.enabled !== false,
      hasLogo: !!kit.logoUrl,
      initialCredits: unlimited ? null : credits.total,
    },
  }
}
