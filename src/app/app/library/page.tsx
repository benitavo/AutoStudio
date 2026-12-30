import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { ensureWorkspaceId } from '@/lib/workspace'
import { COVER_TOOL, isKeptPhoto, isPresentationVideo, isVideoRender } from '@/lib/presentation-video/plan'
import { isRealHostedUrl } from '@/lib/photo-url'
import PhotoGrid from '@/components/app/PhotoGrid'
import { failStaleGenerations } from '@/lib/stale-generations'
import { getTr } from '@/i18n/tr.server'

export default async function LibraryPage() {
  const tr = await getTr()
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')

  const wsId = session.user.workspaceId ?? await ensureWorkspaceId(session.user.id, session.user.name)

  // A render whose function was killed shows as failed (and refunded) as soon as the dealer
  // looks, not only after the nightly job.
  await failStaleGenerations(wsId)

  const [photos, total] = await Promise.all([db.photo.findMany({
    where: {
      workspaceId: wsId,
      status: { in: ['ENHANCED', 'PROCESSING', 'FAILED', 'UPLOADED', 'EXPIRED'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { vehicle: { select: { name: true } } },
  }), db.photo.count({ where: { workspaceId: wsId, status: { in: ['ENHANCED', 'EXPIRED'] } } })])

  const enhancedCount = photos.filter(p => p.status === 'ENHANCED').length
  const runningCount = photos.filter(p => p.status === 'PROCESSING').length

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      {/* Hero */}
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="mx-auto px-6 lg:px-10 py-8 max-w-[1480px]">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-as-amber mb-2">{tr('Médiathèque')}</div>
              <h1 className="font-display font-bold text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">{tr('Mes rendus.')}</h1>
              <p className="text-as-muted mt-2 text-[15px]">
                {photos.length === 0
                  ? tr('Aucun rendu encore — générez votre première photo')
                  : tr('{0} rendu{1} généré{2}{3}', [enhancedCount, enhancedCount !== 1 ? 's' : '', enhancedCount !== 1 ? 's' : '', runningCount > 0 ? tr(' · {0} en cours', [runningCount]) : ''])
                }
              </p>
            </div>
            <Link
              href="/app/create"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-as-action hover:bg-as-action-hover text-as-ink font-semibold text-sm transition-all"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />{' '}{tr('Nouveau rendu')}</Link>
          </div>
        </div>
      </section>

      <PhotoGrid latest={3} photos={photos.map(p => ({
        id:           p.id,
        thumbnailUrl: p.thumbnailUrl ?? p.enhancedUrl ?? (isRealHostedUrl(p.originalUrl) ? p.originalUrl : null),
        fullUrl:      p.enhancedUrl ?? p.thumbnailUrl ?? (isRealHostedUrl(p.originalUrl) ? p.originalUrl : null),
        vehicleName:  p.vehicle?.name ?? null,
        styleUsed:    p.styleUsed ?? null,
        status:       p.status,
        createdAt:    p.createdAt.toISOString(),
        processingMs: p.processingMs ?? null,
        isVideo:      isVideoRender(p.toolsUsed),
        isPresentation: isPresentationVideo(p.toolsUsed),
        isKept:       isKeptPhoto(p.toolsUsed),
        isRetouch:    Array.isArray(p.toolsUsed) && (p.toolsUsed.includes('gemini_image_retouch') || p.toolsUsed.includes(COVER_TOOL)),
      }))} />
      {total > 0 && <p className="px-6 text-sm text-as-muted lg:px-10">{tr('{0} rendu{1} depuis l’ouverture de votre compte.', [total.toLocaleString(tr.intl), total === 1 ? '' : 's'])}</p>}
    </div>
  )
}
