import { redirect } from 'next/navigation'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import EditorClient from './EditorClient'

export default async function EditorPage() {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')

  // An account that has never rendered anything is shown around (EditorTour).
  const hasRendered = !!(await db.photo.findFirst({ where: { createdById: session.user.id }, select: { id: true } }))

  return <EditorClient userId={session.user.id} hasRendered={hasRendered} />
}
