import { notFound, redirect } from 'next/navigation'
import { getAvailableCredits } from '@/lib/credits'
import { decorName } from '@/lib/carBackgrounds'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isInsidePicture, isVideoRender, PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE } from '@/lib/presentation-video/plan'
import { isVideoView } from '@/lib/presentation-video/scenario'
import { getAiFeature } from '@/lib/pricing'
import { SITE_URL } from '@/lib/site-config'
import { failStaleGenerations } from '@/lib/stale-generations'
import { isSuperuserAccount } from '@/lib/superusers'
import { statusOf } from '@/lib/vehicles'
import { getTr } from '@/i18n/tr.server'
import { ownVehicle, vehiclePhotos, type CarPhoto } from '@/lib/vehicles.server'
import VehicleClient, { type SheetPhoto } from './VehicleClient'

const toSheet = (p: CarPhoto): SheetPhoto => {
  const video = isVideoRender(p.toolsUsed)
  const kind = isInsidePicture(p.toolsUsed) ? 'interior' : 'exterior'
  const input = (p.generationInput ?? {}) as { roomView?: unknown; shot?: unknown }
  const view = kind === 'exterior' ? input.roomView : input.shot
  return {
    id: p.id, thumb: p.thumbnailUrl ?? p.enhancedUrl!, url: p.enhancedUrl!, video, kind,
    view: !video && isVideoView(view, kind) ? view : null,
    decor: !video && kind === 'exterior' ? decorName(p.styleUsed) : null,
  }
}

export async function generateMetadata() {
  const tr = await getTr()
  return { title: tr('Mes voitures') }
}

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')
  const car = await ownVehicle((await params).id, session.user.id, {
    id: true, workspaceId: true, make: true, model: true, year: true, engine: true, mileage: true, price: true, previousPrice: true, highlights: true, flaws: true,
    trustPoints: true, status: true, coverPhotoId: true, adText: true, postText: true, slug: true, publishedAt: true,
    workspace: { select: { publicPhone: true, publicAddress: true } },
    leads: { orderBy: { createdAt: 'desc' }, take: 50 },
  })
  if (!car) notFound()
  await failStaleGenerations(car.workspaceId)

  const [photos, library, film, text, credits, unlimited] = await Promise.all([
    vehiclePhotos(car.id),
    // Renders made before the sheet, or without it: they can be attached to it.
    db.photo.findMany({
      where: { workspaceId: car.workspaceId, vehicleId: null, status: 'ENHANCED', enhancedUrl: { not: null } },
      orderBy: { createdAt: 'desc' }, take: 48,
      select: { id: true, enhancedUrl: true, thumbnailUrl: true, toolsUsed: true, styleUsed: true, generationInput: true, createdAt: true },
    }),
    getAiFeature(PRESENTATION_FEATURE),
    getAiFeature(PRESENTATION_TEXT_FEATURE),
    getAvailableCredits(car.workspaceId),
    isSuperuserAccount(session.user),
  ])

  return (
    <VehicleClient
      key={car.id}
      siteUrl={SITE_URL}
      car={{
        id: car.id, make: car.make ?? '', model: car.model ?? '', year: car.year ? String(car.year) : '', engine: car.engine ?? '', mileage: car.mileage,
        price: car.price === null ? null : Number(car.price), previousPrice: car.previousPrice === null ? null : Number(car.previousPrice),
        highlights: car.highlights ?? '', flaws: car.flaws ?? '', trustPoints: car.trustPoints, status: statusOf(car.status), coverPhotoId: car.coverPhotoId,
        adText: car.adText ?? '', postText: car.postText ?? '', slug: car.slug, published: !!car.publishedAt,
      }}
      dealer={{ phone: car.workspace.publicPhone ?? '', address: car.workspace.publicAddress ?? '' }}
      photos={photos.map(toSheet)}
      library={library.map(toSheet)}
      leads={car.leads.map(l => ({ id: l.id, name: l.name, phone: l.phone, email: l.email, message: l.message, at: l.createdAt.toISOString() }))}
      film={{ enabled: film?.enabled !== false, withText: text?.enabled !== false, cost: (film?.creditCost ?? 5) + (text?.enabled !== false ? text?.creditCost ?? 1 : 0) }}
      credits={unlimited ? null : credits.total}
    />
  )
}
