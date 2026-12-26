import { redirect } from 'next/navigation'
import { getAvailableCredits } from '@/lib/credits'
import { backgroundName } from '@/lib/carBackgrounds'
import { CAR_VIEWS } from '@/lib/car-view'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isVideoRender, PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE } from '@/lib/presentation-video/plan'
import { getAiFeature } from '@/lib/pricing'
import { isSuperuserAccount } from '@/lib/superusers'
import { ensureWorkspaceId } from '@/lib/workspace'
import VideoClient, { type SourcePhoto } from './VideoClient'

const SHOWN = 60

export default async function VideoPage({ searchParams }: { searchParams: Promise<{ photos?: string | string[] }> }) {
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')
  const workspaceId = session.user.workspaceId ?? await ensureWorkspaceId(session.user.id, session.user.name)

  const asked = String((await searchParams).photos ?? '').split(',').filter(Boolean).slice(0, 20)
  const select = { id: true, enhancedUrl: true, thumbnailUrl: true, styleUsed: true, toolsUsed: true, generationInput: true }
  const [recent, chosen, film, text, credits, unlimited] = await Promise.all([
    db.photo.findMany({ where: { workspaceId, status: 'ENHANCED', enhancedUrl: { not: null } }, orderBy: { createdAt: 'desc' }, take: SHOWN, select }),
    // Picked in the library, maybe older than the latest ones.
    asked.length ? db.photo.findMany({ where: { workspaceId, status: 'ENHANCED', enhancedUrl: { not: null }, id: { in: asked } }, select }) : [],
    getAiFeature(PRESENTATION_FEATURE),
    getAiFeature(PRESENTATION_TEXT_FEATURE),
    getAvailableCredits(workspaceId),
    isSuperuserAccount(session.user),
  ])

  const seen = new Set<string>()
  const photos: SourcePhoto[] = [...recent, ...chosen]
    .filter(p => !isVideoRender(p.toolsUsed) && !seen.has(p.id) && seen.add(p.id))
    .map(p => {
      const view = (p.generationInput as { roomView?: string | null } | null)?.roomView
      return {
        id: p.id,
        url: p.thumbnailUrl ?? p.enhancedUrl!,
        view: CAR_VIEWS.find(v => v.id === view)?.label ?? null,
        decor: backgroundName(p.styleUsed) ?? p.styleUsed ?? 'Personnalisé',
      }
    })

  return (
    <VideoClient
      userId={session.user.id}
      photos={photos}
      initialSelection={asked.filter(id => photos.some(p => p.id === id))}
      costs={{ video: film?.creditCost ?? 3, text: text?.creditCost ?? 1 }}
      enabled={film?.enabled !== false}
      textEnabled={text?.enabled !== false}
      initialCredits={unlimited ? null : credits.total}
    />
  )
}
