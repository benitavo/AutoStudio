import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { cleanField } from '@/lib/presentation-video/vehicle-text.server'
import { checkRateLimit, DAY, tooManyRequests } from '@/lib/rate-limit'
import { carKey, FUELS, GEARBOXES } from '@/lib/vehicle-search'
import { ensureWorkspaceId } from '@/lib/workspace'

const DAILY_MODELS = 60
const SELECT = { make: true, model: true, year: true, engine: true, fuel: true, gearbox: true } as const

async function workspaceOf() {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return null
  return session.user.workspaceId ?? await ensureWorkspaceId(session.user.id, session.user.name)
}

/** The cars this garage added, the latest first. */
export async function GET() {
  const workspaceId = await workspaceOf()
  if (!workspaceId) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  return NextResponse.json({ cars: await db.carModel.findMany({ where: { workspaceId }, orderBy: { createdAt: 'desc' }, take: 300, select: SELECT }) })
}

/** Adds a car the catalogue does not have. The same car typed again is the one already there. */
export async function POST(req: NextRequest) {
  const workspaceId = await workspaceOf()
  if (!workspaceId) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const [make, model] = [cleanField(body?.make, 40), cleanField(body?.model, 40)]
  if (!make || !model) return NextResponse.json({ error: trKey('Indiquez la marque et le modèle.') }, { status: 400 })
  const year = Number(body?.year)
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1) return NextResponse.json({ error: trKey('Indiquez l’année de la voiture.') }, { status: 400 })
  const car = {
    make, model, year,
    engine: cleanField(body?.engine, 60) || null,
    fuel: FUELS.find(f => f === body?.fuel) ?? null,
    gearbox: GEARBOXES.find(g => g === body?.gearbox) ?? null,
  }
  if (!(await checkRateLimit(`car-model:${workspaceId}`, DAILY_MODELS, DAY))) return tooManyRequests(trKey('Limite quotidienne atteinte. Réessayez demain.'))
  const key = carKey(car)
  // Not an upsert, which looks then inserts and can fail on the same car sent twice.
  await db.carModel.createMany({ data: [{ workspaceId, key, ...car }], skipDuplicates: true })
  const saved = await db.carModel.findUniqueOrThrow({ where: { workspaceId_key: { workspaceId, key } }, select: SELECT })
  return NextResponse.json({ car: saved })
}
