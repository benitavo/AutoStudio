import { NextRequest, NextResponse } from 'next/server'
import { parseLocale } from '@/i18n/detect'
import { trKey } from '@/i18n/tr-core'
import { getTr } from '@/i18n/tr.server'
import { isEmailVerified } from '@/lib/auth-guards'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { checkRateLimit, DAY, tooManyRequests } from '@/lib/rate-limit'
import { writeAd } from '@/lib/vehicle-ad.server'
import { AD_ERROR } from '@/lib/vehicle-ad'
import { ownVehicle } from '@/lib/vehicles.server'

export const maxDuration = 60
const DAILY_TEXTS = 60

// Writes the ad and the social post of a car from its sheet. Free, and bounded for that reason. The
// texts are saved: the dealer corrects them on the sheet.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const car = await ownVehicle((await params).id, session.user.id, {
    id: true, workspaceId: true, make: true, model: true, year: true, engine: true, mileage: true, price: true, highlights: true, flaws: true, trustPoints: true,
    workspace: { select: { publicPhone: true, publicAddress: true } },
  })
  if (!car) return NextResponse.json({ error: trKey('Cette voiture est introuvable.') }, { status: 404 })
  if (!car.make || !car.model || !car.year) return NextResponse.json({ error: trKey('Indiquez la marque et le modèle.') }, { status: 400 })
  if (!(await isEmailVerified(session.user.id))) return NextResponse.json({ error: 'email_not_verified' }, { status: 403 })
  if (!(await checkRateLimit(`vehicle-texts:${car.workspaceId}`, DAILY_TEXTS, DAY))) return tooManyRequests('Limite quotidienne de textes atteinte. Réessayez demain.')

  const body = await req.json().catch(() => null) as { locale?: string } | null
  const tr = await getTr(parseLocale(body?.locale) ?? undefined)
  try {
    const kit = await getDefaultBrandKit(car.workspaceId)
    const texts = await writeAd({
      make: car.make, model: car.model, year: car.year, engine: car.engine, mileage: car.mileage, price: car.price === null ? null : Number(car.price),
      highlights: car.highlights, flaws: car.flaws, trustPoints: car.trustPoints,
      // A workspace is first named after the person who opened it: that name is not the dealer's.
      dealer: kit.businessName && kit.businessName !== 'My Workspace' && kit.businessName !== session.user.name ? kit.businessName : null,
      phone: car.workspace.publicPhone, address: car.workspace.publicAddress,
    }, tr)
    await db.vehicle.update({ where: { id: car.id }, data: { adText: texts.ad, postText: texts.post } })
    return NextResponse.json({ adText: texts.ad, postText: texts.post })
  } catch (err) {
    console.error('[vehicles/texts]', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: AD_ERROR }, { status: 500 })
  }
}
