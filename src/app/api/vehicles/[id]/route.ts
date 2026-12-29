import { randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { parseLocale } from '@/i18n/detect'
import { trKey } from '@/i18n/tr-core'
import { isEmailVerified } from '@/lib/auth-guards'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { normalizePhone } from '@/lib/phone'
import { carTitle, LIMITS, newSlug, previousPriceAfter, readVehiclePatch } from '@/lib/vehicles'
import { ownVehicle, vehiclePhotos } from '@/lib/vehicles.server'
import { isVideoRender } from '@/lib/presentation-video/plan'

type Params = { params: Promise<{ id: string }> }
const NOT_FOUND = trKey('Cette voiture est introuvable.')

const SELECT = { id: true, workspaceId: true, make: true, model: true, year: true, name: true, price: true, previousPrice: true, slug: true, publishedAt: true, status: true } as const

// Changes a car's sheet, and puts its page online or takes it down (`published`). The dealer's
// phone and address go with it: they are the workspace's, the same on every car.
export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const car = await ownVehicle((await params).id, session.user.id, SELECT)
  if (!car) return NextResponse.json({ error: NOT_FOUND }, { status: 404 })

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const read = readVehiclePatch(body)
  if ('error' in read) return NextResponse.json({ error: read.error }, { status: 400 })
  const { patch } = read

  const dealer: { publicPhone?: string | null; publicAddress?: string | null } = {}
  if (typeof body?.publicPhone === 'string') {
    const phone = body.publicPhone.trim() ? normalizePhone(body.publicPhone) : null
    if (body.publicPhone.trim() && !phone) return NextResponse.json({ error: trKey('Le numéro de téléphone n’est pas valide.') }, { status: 400 })
    dealer.publicPhone = phone
  }
  if (typeof body?.publicAddress === 'string') dealer.publicAddress = body.publicAddress.replace(/\s+/g, ' ').trim().slice(0, LIMITS.publicAddress) || null

  const named = { make: patch.make ?? car.make, model: patch.model ?? car.model, year: patch.year ?? car.year }
  let page: { slug?: string; publishedAt?: Date | null; metadata?: { locale: string } } = {}
  if (body?.published === true) {
    // A page anyone can open, with a form that writes to the dealer: only for a checked address.
    if (!(await isEmailVerified(session.user.id))) return NextResponse.json({ error: 'email_not_verified' }, { status: 403 })
    const photos = await vehiclePhotos(car.id)
    if (!photos.some(p => !isVideoRender(p.toolsUsed))) return NextResponse.json({ error: trKey('Ajoutez au moins une photo avant de mettre la page en ligne.') }, { status: 400 })
    page = { slug: car.slug ?? newSlug(named, randomBytes(5).toString('hex')), publishedAt: car.publishedAt ?? new Date(), metadata: { locale: parseLocale(body.locale as string) ?? 'fr' } }
  } else if (body?.published === false) page = { publishedAt: null }

  const previousPrice = 'price' in patch
    ? { previousPrice: previousPriceAfter({ price: car.price === null ? null : Number(car.price), previousPrice: car.previousPrice === null ? null : Number(car.previousPrice), onSale: !!car.publishedAt || car.status === 'LISTED' || car.status === 'RESERVED' }, patch.price ?? null) }
    : body?.previousPrice === null ? { previousPrice: null } : {}
  const [saved] = await db.$transaction([
    db.vehicle.update({
      where: { id: car.id },
      data: { ...patch, ...page, ...previousPrice, ...(patch.make || patch.year ? { name: [carTitle(named), named.year].filter(Boolean).join(' ') } : {}) },
      select: SELECT,
    }),
    ...(Object.keys(dealer).length ? [db.workspace.update({ where: { id: car.workspaceId }, data: dealer })] : []),
  ])
  return NextResponse.json({
    slug: saved.slug,
    published: !!saved.publishedAt,
    price: saved.price === null ? null : Number(saved.price),
    previousPrice: saved.previousPrice === null ? null : Number(saved.previousPrice),
    ...dealer,
  })
}

// The car leaves the stock with its page and its messages. Its renders stay in the library.
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const car = await ownVehicle((await params).id, session.user.id, { id: true })
  if (!car) return NextResponse.json({ error: NOT_FOUND }, { status: 404 })
  await db.vehicle.delete({ where: { id: car.id } })
  return NextResponse.json({ ok: true })
}
