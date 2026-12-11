import { Link } from '@/i18n/routing'
import { Check, Minus, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getPricingConfig, listAiFeatures, activePromo } from '@/lib/pricing'
import { listPlans } from '@/lib/plans.server'
import { PricingViewedTracker } from '../_components/PricingViewedTracker'
import { PlanCards } from './_components/PlanCards'
import { PricingFaqAccordion } from './_components/PricingFaqAccordion'
import { getTr } from '@/i18n/tr.server'
import type { Metadata } from 'next'
import { setRequestLocale } from 'next-intl/server'
import { localeAlternates } from '@/lib/seo'
import { parseLocale } from '@/i18n/detect'

// Reads pricing directly via Prisma instead of a client-side fetch to /api/pricing — the
// previous version populated `plans`/`features` from an empty initial state, so the plan
// grid rendered blank for a moment on every load. This is the exact same fix already
// applied to the homepage's pricing section.
export const revalidate = 60

type CellValue = boolean | string

function CellIcon({ value, highlight }: { value: CellValue; highlight: boolean }) {
  if (value === true)  return <Check className="w-5 h-5 text-accent-500 mx-auto" />
  if (value === false) return <Minus className="w-4 h-4 text-charcoal/20 mx-auto" />
  return (
    <span className={cn('text-sm font-semibold', highlight ? 'text-accent-600' : 'text-charcoal/70')}>
      {value}
    </span>
  )
}

async function getPlansAndFeatures() {
  const config = await getPricingConfig()
  const features = await listAiFeatures()
  const plans = listPlans(config)
  return {
    plans,
    promo: activePromo(config),
    costFor: (key: string) => features.find(f => f.key === key)?.creditCost,
  }
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = parseLocale((await params).locale) ?? 'fr'
  const tr = await getTr(locale)
  return {
    title: tr('Tarifs'),
    description: tr('Les formules d\'AutoStudio : un essai gratuit, puis des crédits chaque mois ou pour l\'année, pour vos photos de véhicules.'),
    alternates: localeAlternates('/pricing', locale),
  }
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale) ?? 'fr'
  setRequestLocale(locale)
  const tr = await getTr(locale)
  const { plans, promo, costFor } = await getPlansAndFeatures()
  const creditsLabel = (n: number | undefined) => n == null ? '—' : tr('{0} crédit{1}', [n, n > 1 ? 's' : ''])

  return (
    <div className="pt-32 pb-20 bg-offwhite">
      <PricingViewedTracker source="pricing_page" />

      {/* Header */}
      <div className="page-container text-center max-w-3xl mx-auto mb-16">
        <p className="eyebrow mb-3">{tr('Tarifs')}</p>
        <h1 className="text-[clamp(2.5rem,5vw,4rem)] font-display font-bold text-charcoal mb-5">{tr('Commencez gratuitement,')}<br /><span className="text-gradient">{tr('évoluez à votre rythme.')}</span>
        </h1>
        <p className="text-lg text-charcoal/50 mb-8">{tr('Pas de frais cachés. Chaque action IA consomme des crédits, au tarif affiché ci-dessous.')}</p>
      </div>

      {/* Plan cards */}
      <div className="page-container mb-20">
        <PlanCards plans={plans} promo={promo} />

        {/* Sur-mesure */}
        <div className="max-w-5xl mx-auto card-light rounded-3xl p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <p className="text-xs text-accent-600 uppercase tracking-widest font-semibold mb-1">{tr('Sur-mesure')}</p>
            <h3 className="text-xl font-display font-semibold text-charcoal mb-1">{tr('Volume personnalisé · Multi-sites · Accompagnement dédié')}</h3>
            <p className="text-sm text-charcoal/50">{tr('Pour les groupes de concessions multi-sites. Tarif sur mesure et accompagnement dédié.')}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/contact?type=enterprise" className="px-6 py-3 rounded-2xl border border-charcoal/[0.12] text-sm font-medium text-charcoal/70 hover:text-charcoal hover:border-charcoal/[0.25] transition-all">{tr('Contacter l\'équipe')}</Link>
            {locale === 'fr' && <Link href="/book-a-demo" className="px-6 py-3 rounded-2xl bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold shadow-accent-sm transition-all">{tr('Réserver une démo')}{' '}<ArrowRight className="w-4 h-4 inline ml-1" />
            </Link>}
          </div>
        </div>
      </div>

      {/* Credit cost table */}
      <div className="page-container mb-20">
        <h2 className="text-2xl font-display font-bold text-charcoal text-center mb-10">{tr('Coût en crédits par action')}</h2>
        <div className="max-w-2xl mx-auto rounded-3xl border border-charcoal/[0.08] bg-white overflow-hidden">
          <table className="w-full">
            <tbody>
              <tr className="border-b border-charcoal/[0.06]">
                <td className="px-6 py-4 text-sm text-charcoal/70">{tr('Génération d\'image')}</td>
                <td className="px-6 py-4 text-right font-semibold text-charcoal tabular-nums">{creditsLabel(costFor('imageGeneration'))}</td>
              </tr>
              <tr className="border-b border-charcoal/[0.06]">
                <td className="px-6 py-4 text-sm text-charcoal/70">{tr('Retouche d\'image')}</td>
                <td className="px-6 py-4 text-right font-semibold text-charcoal tabular-nums">{creditsLabel(costFor('imageRetouch'))}</td>
              </tr>
              <tr>
                <td className="px-6 py-4 text-sm text-charcoal/70">{tr('Vidéo marketing (par format)')}</td>
                <td className="px-6 py-4 text-right font-semibold text-charcoal tabular-nums">{creditsLabel(costFor('marketingVideo'))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Comparison table */}
      <div className="page-container mb-20">
        <h2 className="text-2xl font-display font-bold text-charcoal text-center mb-10">{tr('Comparatif complet des forfaits')}</h2>
        <div className="overflow-x-auto rounded-3xl border border-charcoal/[0.08] bg-white">
          <table className="w-full min-w-[640px]">
            <thead>
              <tr className="border-b border-charcoal/[0.07]">
                <th className="text-left px-6 py-5 text-xs text-charcoal/30 uppercase tracking-widest font-semibold w-[40%]">{tr('Fonctionnalité')}</th>
                {plans.map((p) => (
                  <th key={p.id} className={cn('px-4 py-5 text-center', p.id === 'ESSENTIAL' && 'bg-accent-50')}>
                    <span className={cn('text-sm font-bold', p.id === 'ESSENTIAL' ? 'text-accent-600' : 'text-charcoal/70')}>
                      {tr(p.label)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-charcoal/[0.06]">
                <td colSpan={plans.length + 1} className="px-6 py-3 text-xs font-bold uppercase tracking-widest text-accent-600/80 bg-accent-50/50">{tr('Génération de rendus')}</td>
              </tr>
              <tr className="border-t border-charcoal/[0.04] hover:bg-charcoal/[0.015] transition-colors">
                <td className="px-6 py-3.5 text-sm text-charcoal/60">{tr('Crédits inclus / mois')}</td>
                {plans.map(p => (
                  <td key={p.id} className={cn('px-4 py-3.5 text-center', p.id === 'ESSENTIAL' && 'bg-accent-50/30')}>
                    <CellIcon value={p.credits.toLocaleString(tr.intl)} highlight={p.id === 'ESSENTIAL'} />
                  </td>
                ))}
              </tr>
              <tr className="border-t border-charcoal/[0.04] hover:bg-charcoal/[0.015] transition-colors">
                <td className="px-6 py-3.5 text-sm text-charcoal/60">{tr('Génération d\'images IA')}</td>
                {plans.map(p => (
                  <td key={p.id} className={cn('px-4 py-3.5 text-center', p.id === 'ESSENTIAL' && 'bg-accent-50/30')}>
                    <CellIcon value={true} highlight={p.id === 'ESSENTIAL'} />
                  </td>
                ))}
              </tr>
              <tr className="border-t border-charcoal/[0.04] hover:bg-charcoal/[0.015] transition-colors">
                <td className="px-6 py-3.5 text-sm text-charcoal/60">{tr('Génération de vidéos')}</td>
                {plans.map(p => (
                  <td key={p.id} className={cn('px-4 py-3.5 text-center', p.id === 'ESSENTIAL' && 'bg-accent-50/30')}>
                    <CellIcon value={p.id !== 'FREE'} highlight={p.id === 'ESSENTIAL'} />
                  </td>
                ))}
              </tr>
              <tr className="border-t border-charcoal/[0.06]">
                <td colSpan={plans.length + 1} className="px-6 py-3 text-xs font-bold uppercase tracking-widest text-accent-600/80 bg-accent-50/50">{tr('Compte & support')}</td>
              </tr>
              <tr className="border-t border-charcoal/[0.04] hover:bg-charcoal/[0.015] transition-colors">
                <td className="px-6 py-3.5 text-sm text-charcoal/60">{tr('Support prioritaire')}</td>
                {plans.map(p => (
                  <td key={p.id} className={cn('px-4 py-3.5 text-center', p.id === 'ESSENTIAL' && 'bg-accent-50/30')}>
                    <CellIcon value={p.id !== 'FREE'} highlight={p.id === 'ESSENTIAL'} />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Pricing FAQ */}
      <div className="page-container max-w-2xl">
        <h2 className="text-2xl font-display font-bold text-charcoal text-center mb-10">{tr('Questions fréquentes sur les tarifs')}</h2>
        <PricingFaqAccordion
          imageGenerationCost={costFor('imageGeneration') ?? 1}
          imageRetouchCost={costFor('imageRetouch') ?? 1}
          marketingVideoCost={costFor('marketingVideo') ?? 1}
          freeCredits={plans[0].credits}
          yearly={plans.some(p => p.yearlyPrice)}
        />
      </div>
    </div>
  )
}
