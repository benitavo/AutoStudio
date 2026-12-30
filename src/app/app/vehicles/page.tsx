import { redirect } from 'next/navigation'
import { getTr } from '@/i18n/tr.server'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isInsidePicture, isVideoRender } from '@/lib/presentation-video/plan'
import { carTitle, formatMileage, formatPrice, statusOf } from '@/lib/vehicles'
import { ensureWorkspaceId } from '@/lib/workspace'
import VehicleList, { type ListedCar } from './VehicleList'

export async function generateMetadata() {
  const tr = await getTr()
  return { title: tr('Mes voitures') }
}

// The cars given a sheet when the stock had its place in the menu: reached from the account's page,
// by those who have some.
export default async function VehiclesPage() {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')
  const workspaceId = session.user.workspaceId ?? await ensureWorkspaceId(session.user.id, session.user.name)
  const tr = await getTr()
  const cars = await db.vehicle.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
    take: 300,
    include: {
      coverPhoto: { select: { thumbnailUrl: true, enhancedUrl: true, status: true } },
      photos: { where: { status: 'ENHANCED', enhancedUrl: { not: null } }, orderBy: { createdAt: 'asc' }, take: 20, select: { thumbnailUrl: true, enhancedUrl: true, toolsUsed: true } },
      _count: { select: { leads: true, photos: { where: { status: 'ENHANCED' } } } },
    },
  })
  if (!cars.length) redirect('/app/create')
  const listed: ListedCar[] = cars.map(c => {
    const pictures = c.photos.filter(p => !isVideoRender(p.toolsUsed))
    const cover = (c.coverPhoto?.status === 'ENHANCED' ? c.coverPhoto : null) ?? pictures.find(p => !isInsidePicture(p.toolsUsed)) ?? pictures[0]
    return {
      id: c.id,
      title: carTitle(c),
      line: [c.year, c.mileage !== null && formatMileage(c.mileage, tr)].filter(Boolean).join(' · '),
      price: c.price === null ? null : formatPrice(Number(c.price), tr),
      status: statusOf(c.status),
      cover: cover ? cover.thumbnailUrl ?? cover.enhancedUrl : null,
      online: !!c.publishedAt,
      leads: c._count.leads,
      photos: c._count.photos,
    }
  })
  return <VehicleList cars={listed} />
}
