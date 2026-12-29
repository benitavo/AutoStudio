import { redirect } from 'next/navigation'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { carTitle } from '@/lib/vehicles'
import { ownVehicle } from '@/lib/vehicles.server'
import EditorClient from './EditorClient'

export default async function EditorPage({ searchParams }: { searchParams: Promise<{ vehicle?: string | string[] }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')

  // An account that has never rendered anything is shown around (EditorTour).
  const hasRendered = !!(await db.photo.findFirst({ where: { createdById: session.user.id }, select: { id: true } }))

  // The car of the stock these photos are of: its renders go straight to its sheet.
  const { vehicle: asked } = await searchParams
  const car = typeof asked === 'string' && asked ? await ownVehicle(asked, session.user.id, { id: true, make: true, model: true, year: true, name: true }) : null

  return <EditorClient userId={session.user.id} hasRendered={hasRendered} vehicle={car && { id: car.id, title: [carTitle(car), car.year].filter(Boolean).join(' ') }} />
}
