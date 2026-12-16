import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ImageIcon, ArrowRight, AlertCircle, CreditCard, Sparkles, Clock3 } from 'lucide-react'
import { getSessionOrDevBypass } from '@/lib/dev-auth'
import { db } from '@/lib/db'
import { ensureWorkspaceId } from '@/lib/workspace'
import { isRealHostedUrl } from '@/lib/photo-url'
import PhotoGrid from '@/components/app/PhotoGrid'
import OnboardingBanner from '@/app/app/_components/OnboardingBanner'
import { PendingUploadRedirect } from '@/app/app/_components/PendingUploadRedirect'
import { getTr } from '@/i18n/tr.server'
import { LanguageSelect } from '@/components/LanguageSelect'

export default async function DashboardPage() {
  const tr = await getTr()
  const session = await getSessionOrDevBypass()
  if (!session?.user?.id) redirect('/signin')

  const userId      = session.user.id
  const workspaceId = session.user.workspaceId

  // An account without a workspace (its provisioning failed at sign-up) gets one here: sending
  // it to /signin instead looped, since the middleware sends signed-in users back to /app.
  const workspace =
    (workspaceId ? await db.workspace.findUnique({ where: { id: workspaceId } }) : null) ??
    await db.workspace.findUnique({ where: { id: await ensureWorkspaceId(userId, session.user.name) } })

  if (!workspace) redirect('/signin')

  const wsId = workspace.id

  const [recentPhotos, totalRenders] = await Promise.all([
    db.photo.findMany({
      where:   { workspaceId: wsId, status: 'ENHANCED' },
      orderBy: { createdAt: 'desc' },
      take:    3,
      include: { vehicle: { select: { name: true } } },
    }),
    db.photo.count({ where: { workspaceId: wsId, status: { in: ['ENHANCED', 'EXPIRED'] } } }),
  ])

  const creditsRemaining = workspace.monthlyCredits + workspace.bonusCredits

  return (
    <div className="pb-24 lg:pb-12 bg-as-cream min-h-screen">
      <PendingUploadRedirect />

      {/* No-credits banner */}
      {creditsRemaining === 0 && (
        <div className="mx-6 lg:mx-10 mt-6 flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200">
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" strokeWidth={1.75} />
          <div className="flex-1">
            <p className="text-sm font-semibold text-rose-700">{tr('Plus de crédits disponibles')}</p>
            <p className="text-xs text-rose-600/70 mt-0.5">{tr('Vous avez utilisé tous vos crédits. Abonnez-vous pour continuer.')}</p>
          </div>
          <Link
            href="/app/billing?upgrade=1"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <CreditCard className="w-3.5 h-3.5" />{' '}{tr('S\'abonner')}</Link>
        </div>
      )}

      {/* Header */}
      <section className="border-b border-as-line bg-gradient-to-b from-as-cream to-transparent">
        <div className="px-6 lg:px-10 py-8 lg:py-10 max-w-[1480px]">
          {/* On a phone the sidebar, and its language menu, are hidden. */}
          <div className="lg:hidden -mt-5 mb-1 flex justify-end"><LanguageSelect /></div>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div>
              <h1 className="font-display font-bold tracking-tight text-[clamp(1.9rem,4vw,2.6rem)] leading-[1.1] text-as-ink">{tr('Tableau de bord')}</h1>
              <p className="text-as-muted mt-2 text-[15px]">
                <span className="text-as-amber font-semibold">{creditsRemaining.toLocaleString(tr.intl)}</span>{' '}{tr('crédits restants')}</p>
            </div>
            <Link
              href="/app/editor"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-as-action hover:bg-as-action-hover text-as-ink font-semibold text-sm transition-all"
            >
              <Sparkles className="w-4 h-4" />{' '}{tr('Générer un rendu')}</Link>
          </div>
        </div>
      </section>

      <div className="px-6 lg:px-10 py-8 max-w-[1480px]">
        {/* Getting started checklist — hides itself once every real step is done */}
        <div className="mb-6">
          <OnboardingBanner photoCount={totalRenders} />
        </div>

        {/* Stats */}
        <div className="grid sm:grid-cols-2 gap-4 mb-6">
          <div className="rounded-2xl border border-as-line bg-white px-5 py-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-as-cream border border-as-line flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5 text-as-amber" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-display font-bold text-xl text-as-ink leading-none">{totalRenders}</p>
              <p className="text-xs text-as-muted mt-1">{tr('Rendu{0} généré{1} au total', [totalRenders !== 1 ? 's' : '', totalRenders !== 1 ? 's' : ''])}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-as-line bg-white px-5 py-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-as-cream border border-as-line flex items-center justify-center shrink-0">
              <Clock3 className="w-5 h-5 text-as-amber" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-display font-bold text-xl text-as-ink leading-none">{creditsRemaining.toLocaleString(tr.intl)}</p>
              <p className="text-xs text-as-muted mt-1">{tr('Crédits restants')}</p>
            </div>
          </div>
        </div>

        {/* Library */}
        <section className="rounded-2xl border border-as-line bg-white overflow-hidden shadow-sm">
          <header className="flex items-center justify-between px-5 py-4 border-b border-as-line gap-3">
            <div>
              <h2 className="font-display font-semibold text-[15px] text-as-ink">{tr('Mes 3 derniers rendus')}</h2>
              <p className="text-[11px] text-as-muted mt-0.5">{tr('Un rendu non téléchargé est automatiquement supprimé après 30 jours.')}</p>
            </div>
            <Link href="/app/library" className="hit-area relative text-[12px] text-as-amber hover:text-as-ink inline-flex items-center gap-1 font-medium shrink-0">{tr('Voir tout')}{' '}<ArrowRight className="w-3 h-3" />
            </Link>
          </header>

          <PhotoGrid photos={recentPhotos.map(p => ({
            id:           p.id,
            thumbnailUrl: p.thumbnailUrl ?? p.enhancedUrl ?? (isRealHostedUrl(p.originalUrl) ? p.originalUrl : null),
            fullUrl:      p.enhancedUrl ?? p.thumbnailUrl ?? (isRealHostedUrl(p.originalUrl) ? p.originalUrl : null),
            vehicleName:  p.vehicle?.name ?? null,
            styleUsed:    p.styleUsed ?? null,
            status:       p.status,
            createdAt:    p.createdAt.toISOString(),
            processingMs: p.processingMs ?? null,
            isVideo:      Array.isArray(p.toolsUsed) && p.toolsUsed.includes('veo_video_generation'),
            isRetouch:    Array.isArray(p.toolsUsed) && p.toolsUsed.includes('gemini_image_retouch'),
          }))} />
        </section>
      </div>
    </div>
  )
}
