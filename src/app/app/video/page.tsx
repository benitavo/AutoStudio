import { redirect } from 'next/navigation'
import { getDefaultBrandKit } from '@/lib/brand-kit'
import { getAvailableCredits } from '@/lib/credits'
import { decorName } from '@/lib/carBackgrounds'
import { db } from '@/lib/db'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { isInsidePicture, isVideoRender, PRESENTATION_FEATURE, PRESENTATION_TEXT_FEATURE } from '@/lib/presentation-video/plan'
import { isVideoView } from '@/lib/presentation-video/scenario'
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
  const [recent, chosen, film, text, credits, unlimited, kit] = await Promise.all([
    db.photo.findMany({ where: { workspaceId, status: 'ENHANCED', enhancedUrl: { not: null } }, orderBy: { createdAt: 'desc' }, take: SHOWN, select }),
    // Picked in the library or the editor, maybe older than the latest ones.
    asked.length ? db.photo.findMany({ where: { workspaceId, status: 'ENHANCED', enhancedUrl: { not: null }, id: { in: asked } }, select }) : [],
    getAiFeature(PRESENTATION_FEATURE),
    getAiFeature(PRESENTATION_TEXT_FEATURE),
    getAvailableCredits(workspaceId),
    isSuperuserAccount(session.user),
    getDefaultBrandKit(workspaceId),
  ])

  const seen = new Set<string>()
  const photos: SourcePhoto[] = [...recent, ...chosen]
    .filter(p => !isVideoRender(p.toolsUsed) && !seen.has(p.id) && seen.add(p.id))
    .map(p => {
      const kind = isInsidePicture(p.toolsUsed) ? 'interior' : 'exterior'
      const input = (p.generationInput ?? {}) as { roomView?: unknown; shot?: unknown }
      const view = kind === 'exterior' ? input.roomView : input.shot
      return {
        id: p.id,
        url: p.thumbnailUrl ?? p.enhancedUrl!,
        view: isVideoView(view, kind) ? view : null,
        kind,
        decor: kind === 'exterior' ? decorName(p.styleUsed) : null,
      }
    })

  return (
    <VideoClient
      userId={session.user.id}
      photos={photos}
      initialSelection={asked.filter(id => photos.some(p => p.id === id))}
      costs={{ video: film?.creditCost ?? 5, text: text?.creditCost ?? 1 }}
      enabled={film?.enabled !== false}
      textEnabled={text?.enabled !== false}
      hasLogo={!!kit.logoUrl}
      initialCredits={unlimited ? null : credits.total}
    />
  )
}
