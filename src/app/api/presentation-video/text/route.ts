import { NextRequest, NextResponse } from 'next/server'
import { trKey } from '@/i18n/tr-core'
import { routing, type Locale } from '@/i18n/routing-config'
import { isEmailVerified } from '@/lib/auth-guards'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isOwnBlobUrl } from '@/lib/photo-url'
import { isInsidePicture, isVideoRender, MAX_PHOTOS, MIN_PHOTOS } from '@/lib/presentation-video/plan'
import { isFilmLength, limitsOf, SHEET_SECONDS } from '@/lib/presentation-video/signature'
import { isBusiness, isTextStyle } from '@/lib/presentation-video/voices'
import { isVideoView, type ViewKind } from '@/lib/presentation-video/scenario'
import { readVehicle, writeScenario } from '@/lib/presentation-video/vehicle-text.server'
import { checkRateLimit, tooManyRequests, DAY } from '@/lib/rate-limit'

export const maxDuration = 90

const DAILY_TEXTS = 40

/** The picture the writer looks at: the small copy is enough, and quicker to fetch. */
async function loadPicture(url: string): Promise<Buffer> {
  if (url.startsWith('data:image/')) return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  if (!isOwnBlobUrl(url)) throw new Error('picture not on our storage')
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`picture unreachable (${res.status})`)
  return Buffer.from(await res.arrayBuffer())
}

// The draft is free, its credit is taken with the video that carries it (../route.ts): the dealer
// sees the text before paying for it. Bounded so that it is not a free text service. The writer sees
// the pictures, in the order of the video, so that each sentence speaks of what is on screen.
export async function POST(req: NextRequest) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const userId = session.user.id

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const vehicle = readVehicle(body?.vehicle)
  if (!vehicle) return NextResponse.json({ error: trKey('Choisissez la marque, le modèle et l’année.') }, { status: 400 })
  const locale: Locale = routing.locales.includes(body?.locale as Locale) ? body!.locale as Locale : 'fr'
  const asked = Array.isArray(body?.lines) ? body.lines.map(l => (l ?? {}) as { photoId?: unknown; view?: unknown }) : []
  if (asked.length < MIN_PHOTOS || asked.length > MAX_PHOTOS || !asked.every(l => typeof l.photoId === 'string')) {
    return NextResponse.json({ error: trKey('Choisissez entre 1 et 10 photos.') }, { status: 400 })
  }

  if (!(await isEmailVerified(userId))) {
    return NextResponse.json({ error: 'email_not_verified', message: 'Vérifiez votre adresse e-mail pour générer un texte.' }, { status: 403 })
  }
  const found = await db.photo.findMany({
    where: { id: { in: asked.map(l => l.photoId as string) }, status: 'ENHANCED', workspace: { members: { some: { userId } } } },
    select: { id: true, workspaceId: true, enhancedUrl: true, thumbnailUrl: true, toolsUsed: true, generationInput: true },
  })
  const photos = asked.flatMap(l => found.find(p => p.id === l.photoId && p.enhancedUrl && !isVideoRender(p.toolsUsed)) ?? [])
  if (photos.length !== asked.length || new Set(photos.map(p => p.workspaceId)).size !== 1) {
    return NextResponse.json({ error: trKey('Une de ces photos n’est plus disponible. Rechargez la page.') }, { status: 404 })
  }
  if (!(await checkRateLimit(`presentation-text:${userId}`, DAILY_TEXTS, DAY))) {
    return tooManyRequests('Limite quotidienne de textes atteinte. Réessayez demain.')
  }

  // The full-screen film: its sheet lasts longer than the logo, and its length may be chosen.
  const signature = body?.template === 'signature'
  const apiKey = process.env.GEMINI_API_KEY
  const kinds: ViewKind[] = photos.map(p => (isInsidePicture(p.toolsUsed) ? 'interior' : 'exterior'))
  let scenario: Awaited<ReturnType<typeof writeScenario>> = null
  if (apiKey) {
    try {
      const [images, kit] = await Promise.all([
        Promise.all(photos.map(p => loadPicture(p.thumbnailUrl ?? p.enhancedUrl!).catch(() => loadPicture(p.enhancedUrl!)))),
        getDefaultBrandKit(photos[0].workspaceId),
      ])
      scenario = await writeScenario(apiKey, {
        vehicle,
        locale,
        // The end card takes two seconds of the video, when the dealer has a logo.
        card: signature ? (body?.sheet !== false ? SHEET_SECONDS : 0) : !!kit.logoUrl,
        style: isTextStyle(body?.style) ? body.style : undefined,
        business: isBusiness(body?.business) ? body.business : undefined,
        limits: signature && isFilmLength(body?.length) ? limitsOf(body.length) : undefined,
        pictures: photos.map((p, i) => {
          const input = (p.generationInput ?? {}) as { roomView?: unknown; shot?: unknown }
          const own = kinds[i] === 'exterior' ? input.roomView : input.shot
          const view = isVideoView(asked[i].view, kinds[i]) ? asked[i].view as string : isVideoView(own, kinds[i]) ? own : null
          return { view, kind: kinds[i], image: images[i] }
        }),
      })
    } catch (err) {
      console.error('[presentation-video/text]', err instanceof Error ? err.message : err)
    }
  }
  if (!scenario) {
    return NextResponse.json({ error: trKey('Le texte n’a pas pu être généré. Réessayez, ou écrivez le vôtre.') }, { status: 502 })
  }
  if (scenario.lines.every(l => l.length === 0)) {
    return NextResponse.json({ error: trKey('Nous n’avons pas de données fiables sur ce véhicule. Écrivez votre texte.') }, { status: 422 })
  }
  return NextResponse.json({ known: scenario.known, lines: scenario.lines.map(l => l.join(' ')), cover: scenario.cover })
}
