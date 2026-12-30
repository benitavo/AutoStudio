import { NextRequest, NextResponse } from 'next/server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { parseLocale } from '@/i18n/detect'

/** A short field: trimmed, cut at what the site can show, null when empty or not a text. */
const short = (v: unknown, max = 80) => (typeof v === 'string' && v.trim().slice(0, max)) || null

export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { workspaceId, quote, stars, displayName, role, location, company, result, locale } = await req.json() as {
    workspaceId?: string
    quote?: string
    stars?: number
    displayName?: string
    role?: string
    location?: string
    company?: string
    result?: string
    locale?: string
  }

  if (typeof workspaceId !== 'string' || typeof quote !== 'string' || !workspaceId || !quote.trim() || !short(displayName)) {
    return NextResponse.json({ error: 'workspaceId, quote et displayName sont requis' }, { status: 400 })
  }
  if (quote.trim().length > 600) {
    return NextResponse.json({ error: 'Le témoignage est trop long (600 caractères max).' }, { status: 400 })
  }

  const member = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: session.user.id } },
  })
  if (!member) return NextResponse.json({ error: 'Accès refusé' }, { status: 403 })

  const starsInt = Math.min(5, Math.max(1, Math.round(Number(stars) || 5)))

  const review = await db.review.create({
    data: {
      workspaceId,
      userId: session.user.id,
      quote: quote.trim(),
      stars: starsInt,
      displayName: short(displayName)!,
      role: short(role),
      location: short(location),
      company: short(company),
      result: short(result, 120),
      locale: parseLocale(locale) ?? 'fr',
      // approved defaults to false — an admin reviews it before it can show publicly.
    },
  })

  return NextResponse.json({ id: review.id })
}
