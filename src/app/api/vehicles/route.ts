import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { checkRateLimit, DAY, tooManyRequests } from '@/lib/rate-limit'
import { carTitle, readVehiclePatch } from '@/lib/vehicles'
import { ensureWorkspaceId } from '@/lib/workspace'

/** A large group's arrivals, and more. */
const DAILY_VEHICLES = 200

// A new car in the stock: make, model and year are enough, the rest is filled in on its sheet.
export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const read = readVehiclePatch(await req.json().catch(() => null))
  if ('error' in read) return NextResponse.json({ error: read.error }, { status: 400 })
  const { make, model, year } = read.patch
  if (!make || !model) return NextResponse.json({ error: trKey('Indiquez la marque et le modèle.') }, { status: 400 })
  if (!year) return NextResponse.json({ error: trKey('Indiquez l’année de la voiture.') }, { status: 400 })

  const workspaceId = session.user.workspaceId ?? await ensureWorkspaceId(session.user.id, session.user.name)
  if (!(await checkRateLimit(`vehicle-new:${workspaceId}`, DAILY_VEHICLES, DAY))) return tooManyRequests(trKey('Limite quotidienne atteinte. Réessayez demain.'))
  const vehicle = await db.vehicle.create({ data: { ...read.patch, workspaceId, name: `${carTitle({ make, model, year })} ${year}` }, select: { id: true } })
  return NextResponse.json({ id: vehicle.id })
}
