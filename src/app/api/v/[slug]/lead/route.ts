import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { db } from '@/lib/db'
import { sendVehicleLeadEmail } from '@/lib/email'
import { normalizePhone } from '@/lib/phone'
import { checkRateLimit, clientIp, DAY, HOUR, tooManyRequests } from '@/lib/rate-limit'
import { SITE_URL } from '@/lib/site-config'
import { carTitle, pageLocale } from '@/lib/vehicles'

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/
const line = (raw: unknown, max: number) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max) : '')

// A buyer's message from a car's page: kept on the car's sheet, and sent to the dealer by email.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  // A field no person sees: a robot that fills it is thanked, and nothing is kept.
  if (line(body?.website, 10)) return NextResponse.json({ ok: true })
  const name = line(body?.name, 80)
  const email = line(body?.email, 254)
  const phone = normalizePhone(body?.phone)
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 1500) : ''
  if (!name) return NextResponse.json({ error: trKey('Indiquez votre nom.') }, { status: 400 })
  if (email && !EMAIL.test(email)) return NextResponse.json({ error: trKey('L’adresse e-mail n’est pas valide.') }, { status: 400 })
  if (typeof body?.phone === 'string' && body.phone.trim() && !phone) return NextResponse.json({ error: trKey('Le numéro de téléphone n’est pas valide.') }, { status: 400 })
  if (!email && !phone) return NextResponse.json({ error: trKey('Laissez un téléphone ou un e-mail pour que le vendeur puisse vous répondre.') }, { status: 400 })

  const car = await db.vehicle.findFirst({
    where: { slug, publishedAt: { not: null } },
    select: {
      id: true, make: true, model: true, year: true, name: true, status: true, metadata: true,
      workspace: { select: { members: { where: { role: 'OWNER' }, select: { user: { select: { email: true } } }, take: 3 } } },
    },
  })
  if (!car || car.status === 'SOLD') return NextResponse.json({ error: trKey('Cette voiture n’est plus proposée.') }, { status: 404 })
  if (!(await checkRateLimit(`lead-ip:${clientIp(req)}`, 8, HOUR)) || !(await checkRateLimit(`lead-car:${car.id}`, 60, DAY))) return tooManyRequests(trKey('Trop de messages envoyés. Réessayez plus tard ou appelez le vendeur.'))

  await db.vehicleLead.create({ data: { vehicleId: car.id, name, email: email || null, phone, message: message || null } })
  // The message is on the sheet whatever becomes of the email. In the page's language: the dealer's.
  await Promise.all(car.workspace.members.map(m => sendVehicleLeadEmail(m.user.email, {
    car: [carTitle(car), car.year].filter(Boolean).join(' '), name, email: email || null, phone, message, sheetUrl: `${SITE_URL}/app/vehicles/${car.id}`,
  }, pageLocale(car.metadata))))
  return NextResponse.json({ ok: true })
}
