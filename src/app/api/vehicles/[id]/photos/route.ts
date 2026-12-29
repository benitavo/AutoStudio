import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { ownVehicle } from '@/lib/vehicles.server'
import { isVideoRender } from '@/lib/presentation-video/plan'

const ids = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, 60) : [])

// Attaches renders of the library to a car, takes some off, or chooses the one shown first.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const car = await ownVehicle((await params).id, session.user.id, { id: true, workspaceId: true, coverPhotoId: true })
  if (!car) return NextResponse.json({ error: trKey('Cette voiture est introuvable.') }, { status: 404 })

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const [add, remove] = [ids(body?.add), ids(body?.remove)]
  // Only the workspace's own finished renders, and never one taken from another car.
  if (add.length) await db.photo.updateMany({ where: { id: { in: add }, workspaceId: car.workspaceId, status: 'ENHANCED', vehicleId: null }, data: { vehicleId: car.id } })
  if (remove.length) {
    await db.photo.updateMany({ where: { id: { in: remove }, vehicleId: car.id }, data: { vehicleId: null } })
    if (car.coverPhotoId && remove.includes(car.coverPhotoId)) await db.vehicle.update({ where: { id: car.id }, data: { coverPhotoId: null } })
  }
  if (typeof body?.cover === 'string') {
    const photo = await db.photo.findFirst({ where: { id: body.cover, vehicleId: car.id, status: 'ENHANCED' }, select: { id: true, toolsUsed: true } })
    if (!photo || isVideoRender(photo.toolsUsed)) return NextResponse.json({ error: trKey('Une de ces photos n’est plus disponible. Rechargez la page.') }, { status: 404 })
    await db.vehicle.update({ where: { id: car.id }, data: { coverPhotoId: photo.id } })
  }
  return NextResponse.json({ ok: true })
}
