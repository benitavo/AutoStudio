import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { routing, type Locale } from '@/i18n/routing-config'
import { isEmailVerified } from '@/lib/auth-guards'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { readVehicle, writeVehicleText } from '@/lib/presentation-video/vehicle-text.server'
import { checkRateLimit, tooManyRequests, DAY } from '@/lib/rate-limit'

export const maxDuration = 30

const DAILY_TEXTS = 40

// The draft is free, its credit is taken with the video that carries it (../route.ts): the dealer
// sees the text before paying for it. Bounded so that it is not a free text service.
export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const vehicle = readVehicle(body?.vehicle)
  if (!vehicle) return NextResponse.json({ error: trKey('Choisissez la marque, le modèle et l’année.') }, { status: 400 })
  const locale: Locale = routing.locales.includes(body?.locale) ? body.locale : 'fr'

  if (!(await isEmailVerified(session.user.id))) {
    return NextResponse.json({ error: 'email_not_verified', message: 'Vérifiez votre adresse e-mail pour générer un texte.' }, { status: 403 })
  }
  if (!(await checkRateLimit(`presentation-text:${session.user.id}`, DAILY_TEXTS, DAY))) {
    return tooManyRequests('Limite quotidienne de textes atteinte. Réessayez demain.')
  }

  const apiKey = process.env.GEMINI_API_KEY
  const text = apiKey ? await writeVehicleText(apiKey, vehicle, locale) : null
  if (text === null) {
    return NextResponse.json({ error: trKey('Le texte n’a pas pu être généré. Réessayez, ou écrivez le vôtre.') }, { status: 502 })
  }
  if (!text) {
    return NextResponse.json({ error: trKey('Nous n’avons pas de données fiables sur ce véhicule. Écrivez votre texte.') }, { status: 422 })
  }
  return NextResponse.json({ text })
}
