import { NextResponse } from 'next/server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { normalizePhone } from '@/lib/phone'

// The number asked once in the app (PhoneGate) of an account made with Google, which gives none.
export async function POST(req: Request) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const phone = normalizePhone(body?.phone)
  if (!phone) return NextResponse.json({ error: 'Numéro de téléphone invalide.' }, { status: 400 })
  await db.user.update({ where: { id: session.user.id }, data: { phone } })
  return NextResponse.json({ ok: true })
}
