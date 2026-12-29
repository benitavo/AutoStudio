import type { Prisma } from '@/generated/prisma/client'
import { db } from '@/lib/db'
import { isInsidePicture, isVideoRender } from '@/lib/presentation-video/plan'
import { isRealHostedUrl } from '@/lib/photo-url'

/** The car, only for a member of the workspace it belongs to. */
export function ownVehicle<S extends Prisma.VehicleSelect>(id: string, userId: string, select: S) {
  return db.vehicle.findFirst({ where: { id, workspace: { members: { some: { userId } } } }, select })
}

/** The id of a car of that workspace, or null: what a render may be attached to. */
export async function vehicleIn(workspaceId: string, id: unknown): Promise<string | null> {
  if (typeof id !== 'string' || !id) return null
  return (await db.vehicle.findFirst({ where: { id, workspaceId }, select: { id: true } }))?.id ?? null
}

const PHOTO = { id: true, enhancedUrl: true, thumbnailUrl: true, toolsUsed: true, styleUsed: true, generationInput: true, createdAt: true } satisfies Prisma.PhotoSelect
export type CarPhoto = Prisma.PhotoGetPayload<{ select: typeof PHOTO }>

/** The finished pictures and videos of a car, oldest first: the order they were taken in. */
export const vehiclePhotos = (vehicleId: string) =>
  db.photo.findMany({ where: { vehicleId, status: 'ENHANCED', enhancedUrl: { not: null } }, orderBy: { createdAt: 'asc' }, select: PHOTO, take: 80 })

/** The pictures and the latest video a buyer sees, the cover first. */
export function forBuyer(photos: readonly CarPhoto[], coverPhotoId: string | null) {
  const pictures = photos.filter(p => !isVideoRender(p.toolsUsed))
  // The cover, then the outside, then the inside.
  const rank = (p: CarPhoto) => (p.id === coverPhotoId ? 0 : isInsidePicture(p.toolsUsed) ? 2 : 1)
  return {
    pictures: pictures.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(x => x.p),
    video: photos.filter(p => isVideoRender(p.toolsUsed)).at(-1) ?? null,
  }
}

/** A picture for a link preview: a hosted file, never a data URI. */
export const previewUrl = (p: CarPhoto | undefined) => (p && isRealHostedUrl(p.enhancedUrl) ? p.enhancedUrl : null)
