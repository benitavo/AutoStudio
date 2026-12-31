import { NextResponse } from 'next/server'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { settled } from '@/lib/stale-generations'
import { renderStatus } from '@/lib/render-status.server'

// Where a render stands, for an editor that lost its connection while waiting (render-request.ts).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  const { id } = await params
  // Someone else's render is as unknown as one that does not exist.
  const read = () => db.photo.findFirst({ where: { id, workspace: { members: { some: { userId: session.user!.id } } } } })
  const photo = await settled(await read(), read)
  return NextResponse.json(renderStatus(photo), { headers: { 'Cache-Control': 'no-store' } })
}
