import type { Metadata } from 'next'
import { setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/routing'
import { jsonLd, localeAlternates, ORGANIZATION, socialMeta } from '@/lib/seo'
import { parseLocale } from '@/i18n/detect'
import { isEditionPath } from '@/i18n/routing-config'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { fr } from '@/lib/typo'
import { DECOR_COUNT, DECORS_TEXT, getPublicPricing, euros, pricePerRender, type PublicPlan } from '@/lib/public-pricing'
import { carsFor, PHOTOS_PER_CAR, pricePerCar } from '@/lib/plan-price'
import { PageIntro } from '@/components/site/PageIntro'
import { Band, SectionHeading, Check } from '@/components/site/Section'
import { PricingPlans } from '@/components/site/PricingPlans'
import { Faq, type FaqItem } from '@/components/site/Faq'
import { CtaBand } from '@/components/site/CtaBand'
import { TrackedLink } from '../_components/TrackedLink'
import { PricingViewedTracker } from '../_components/PricingViewedTracker'

// Plans, packs and costs are read from PricingConfig and AiFeature (never hardcoded), on the
// server: the page is static and refreshed within this window when an admin changes them. It exists
// in every language (/en/pricing…): its texts go through tr().
export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = parseLocale((await params).locale) ?? 'fr'
  const tr = await getTr(locale)
  const title = tr('Tarifs du logiciel photo pour garages et concessions')
  const description = tr("Les prix de VirtuAuto : des crédits offerts pour essayer, des abonnements sans engagement et des packs de crédits sans abonnement, débités photo par photo.")
  const alternates = localeAlternates('/pricing', locale)
  return {
    title,
    description,
    alternates,
    ...socialMeta(tr, { title: `${title} | VirtuAuto`, description, url: alternates.canonical }),
  }
}

const SUPPORT: Record<PublicPlan['id'], string> = {
  FREE: trKey('Par email'),
  MINI: trKey('Prioritaire'),
  ESSENTIAL: trKey('Prioritaire'),
  PRO: trKey('Dédié'),
  BUSINESS: trKey('Dédié prioritaire'),
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale) ?? 'fr'
  setRequestLocale(locale)
  const tr = await getTr(locale)
  const credits = (n: number) => tr('{0} crédit{1}', [n, n > 1 ? 's' : ''])
  const money = (n: number) => euros(n, tr.intl)
  const { plans, packs, freeCredits, renderCost, retouchCost, videoCost, presentationCost, presentationTextCost, videoNeedsPaidCredits } = await getPublicPricing()
  const perPhoto = (price: number, n: number) => money(Math.round(pricePerRender({ price, credits: n }, renderCost) * 100) / 100)
  const freeRenders = Math.floor(freeCredits / renderCost)
  const yearly = plans.some(p => p.yearlyPrice)

  const paid = plans.filter(p => p.price > 0)
  // The extremes over every way of paying: what « de … à … par voiture » promises in the FAQ.
  const carPrices = paid.flatMap(p => [
    pricePerCar({ price: p.promoPrice ?? p.price, credits: p.credits }, renderCost),
    ...(p.yearlyPrice ? [pricePerCar({ price: p.yearlyPrice / 12, credits: p.credits }, renderCost)] : []),
  ])

  const faq: FaqItem[] = [
    {
      q: tr('Combien coûte une voiture ?'),
      a: tr("Pour {0} photos par voiture, comptez {1}, soit de {2} à {3} par voiture selon le forfait. Vous mettez plus ou moins de photos si vous voulez : seules celles que vous faites sont décomptées.", [PHOTOS_PER_CAR, credits(PHOTOS_PER_CAR * renderCost), money(Math.min(...carPrices)), money(Math.max(...carPrices))]),
    },
    {
      q: tr("Qu'est-ce qu'un crédit ?"),
      a: (videoCost != null
        ? tr("L'unité de compte de VirtuAuto. Un rendu coûte {0}, une retouche {1}, une vidéo {2} par format. Si un rendu échoue, son crédit vous est rendu automatiquement.", [credits(renderCost), credits(retouchCost), credits(videoCost)])
        : tr("L'unité de compte de VirtuAuto. Un rendu coûte {0}, une retouche {1}. Si un rendu échoue, son crédit vous est rendu automatiquement.", [credits(renderCost), credits(retouchCost)]))
        + (presentationCost != null ? ` ${tr('Une vidéo de présentation coûte {0}.', [credits(presentationCost)])}` : '')
        + (presentationCost != null && presentationTextCost != null ? ` ${tr('Le texte affiché sur la vidéo est en option : {0} de plus.', [credits(presentationTextCost)])}` : ''),
    },
    {
      q: tr('Les crédits non utilisés sont-ils reportés ?'),
      a: tr("Les crédits de votre forfait, non : à chaque renouvellement, ils repartent au montant du forfait. Les crédits achetés en pack, eux, restent acquis d'un mois sur l'autre et sont utilisés après ceux du forfait."),
    },
    ...(yearly ? [{
      q: tr("Comment fonctionne l'abonnement annuel ?"),
      a: tr("Vous payez l'année en une fois, à prix réduit, et recevez tout de suite les crédits des douze mois, à utiliser quand vous voulez jusqu'au renouvellement. Une année commencée n'est pas remboursée. Vous arrêtez le renouvellement quand vous voulez, depuis la page Abonnement de votre espace ; sans cela, l'année suivante est facturée à la date anniversaire et les crédits repartent au montant du forfait."),
    }] : []),
    {
      q: tr("Que contient l'offre Découverte ?"),
      a: tr("{0} offerts une seule fois, à l’inscription, sans carte bancaire, avec les {1} décors, votre propre fond et votre logo. Le premier rendu se fait dès l'inscription ; les suivants après la confirmation de votre adresse email.", [credits(freeCredits), DECOR_COUNT])
        + (videoNeedsPaidCredits ? ` ${tr('Une vidéo de présentation coûte {0} : il faut un pack ou un forfait.', [credits(presentationCost!)])}`
          : presentationCost != null ? ` ${tr('De quoi faire quelques rendus et essayer la vidéo de présentation ({0}).', [credits(presentationCost)])}` : ''),
    },
    {
      q: tr('Puis-je changer de forfait ou résilier ?'),
      a: tr("Oui, depuis la page Abonnement de votre espace. Un changement de forfait est immédiat : le nouveau remplace l'ancien, et les jours non utilisés d'un forfait mensuel sont déduits. Les abonnements sont sans engagement : une résiliation prend effet à la fin de la période déjà payée."),
    },
    {
      q: tr('Puis-je acheter des crédits sans abonnement ?'),
      a: tr('Oui. Les packs de crédits s’achètent depuis votre espace, avec ou sans abonnement, en un paiement unique.'),
    },
    {
      q: tr('Comment se fait le paiement ?'),
      a: tr("Par carte bancaire, sur la page de paiement sécurisée de Stripe. VirtuAuto ne voit ni ne conserve vos numéros de carte. Les factures de votre abonnement sont accessibles depuis la page Abonnement de votre espace."),
    },
    {
      q: tr('Vous avez plus de volume ou plusieurs sites ?'),
      a: tr('Écrivez-nous ou réservez une démonstration : nous établissons un tarif sur mesure au-delà du forfait Business.'),
    },
  ]

  return (
    <>
      <script {...jsonLd({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'VirtuAuto',
        url: localeAlternates('/pricing', locale).canonical,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        publisher: ORGANIZATION,
        // What is really charged: a plan sold by the year only is given at its yearly price.
        offers: plans.map(p => {
          const price = p.yearlyOnly && p.yearlyPrice ? p.yearlyPrice : p.promoPrice ?? p.price
          return {
            '@type': 'Offer',
            name: tr(p.name),
            price,
            priceCurrency: 'EUR',
            ...(price > 0 && {
              priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency: 'EUR', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: p.yearlyOnly ? 'ANN' : 'MON' } },
            }),
          }
        }),
      })} />
      <PricingViewedTracker source="pricing_page" />

      <PageIntro
        title={tr('Des prix affichés, sans engagement.')}
        lead={tr('Commencez avec {0} rendus offerts à l’inscription, sans carte bancaire. Chaque forfait donne accès à tout : ils ne diffèrent que par le nombre de rendus et le niveau de support.', [freeRenders])}
      />

      <section aria-labelledby="plans-title" className="pb-16 sm:pb-24">
        <h2 id="plans-title" className="sr-only">{tr('Forfaits')}</h2>
        <div className="page-container">
          <PricingPlans plans={plans} renderCost={renderCost} location="pricing_page" ctaPrefix="pricing" />
          <p className="mt-6 text-sm text-as-muted">
            {yearly
              ? tr('Paiement par carte, sécurisé par Stripe.')
              : tr('Paiement mensuel par carte, sécurisé par Stripe. Résiliable à tout moment depuis votre espace.')}
          </p>
        </div>
      </section>

      <Band tone="atelier" labelledBy="packs-title">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <SectionHeading
            id="packs-title"
            title={fr(tr('Un besoin ponctuel ? Les packs.'))}
            lead={tr("Un paiement unique, sans abonnement. Les crédits d'un pack restent acquis d'un mois sur l'autre et s'ajoutent à ceux de votre forfait.")}
          />
          <ul className="grid gap-4 sm:grid-cols-3">
            {packs.map(pack => {
              const renders = Math.floor(pack.credits / renderCost)
              const perRender = pricePerRender(pack, renderCost)
              return (
                <li key={pack.id} className="flex flex-col rounded-card border border-as-line bg-white p-6">
                  <p className="font-display text-[2.25rem] font-extrabold leading-none tabular-nums text-ink">{money(pack.price)}</p>
                  <p className="mt-3 text-lg font-semibold tabular-nums text-ink">{tr('{0} par voiture', [money(pricePerCar(pack, renderCost))])}</p>
                  <p className="mt-1 text-sm text-as-ink">{tr('{0} voitures, {1} photos chacune', [carsFor(pack.credits, renderCost), PHOTOS_PER_CAR])}</p>
                  <p className="mt-3 text-sm text-as-muted">{credits(pack.credits)}</p>
                  <p className="mt-1 text-sm text-as-muted">
                    {tr('{0} rendus, soit {1} la photo', [renders, money(Math.round(perRender * 100) / 100)])}
                  </p>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="mt-8">
          <TrackedLink href="/signup" ctaId="pricing_packs_signup" label="Créer un compte" location="pricing_page" className="btn btn-secondary h-auto max-w-full whitespace-normal text-center">
            {tr('Créer un compte pour acheter un pack')}
          </TrackedLink>
        </div>
      </Band>

      <Band labelledBy="compare-title">
        <SectionHeading id="compare-title" title={tr('Ce que contient chaque forfait.')} />
        {/* relative: the cells' sr-only labels are absolutely positioned and would otherwise escape
            this scroller and widen the whole page on a phone. */}
        <div role="region" aria-label={tr('Comparatif des forfaits VirtuAuto')} tabIndex={0} className="relative mt-10 overflow-x-auto rounded-card border border-as-line">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <caption className="sr-only">{tr('Comparatif des forfaits VirtuAuto')}</caption>
            <thead>
              <tr className="border-b border-as-line bg-as-surface">
                <th scope="col" className="w-[30%] px-5 py-4 font-semibold text-as-muted">{tr('Forfait')}</th>
                {plans.map(p => (
                  <th key={p.id} scope="col" className="px-5 py-4 font-display text-lg font-extrabold text-ink">{tr(p.name)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="text-as-ink">
              <Row label={tr('Prix par mois, sans engagement')}>
                {plans.map(p => (
                  <Cell key={p.id}>{p.yearlyOnly ? tr("À l'année seulement") : money(p.promoPrice ?? p.price)}</Cell>
                ))}
              </Row>
              {yearly && (
                <Row label={tr('Prix par an, payé en une fois')}>
                  {plans.map(p => <Cell key={p.id}>{p.yearlyPrice ? money(p.yearlyPrice) : money(0)}</Cell>)}
                </Row>
              )}
              <Row label={tr('Voitures par mois ({0} photos chacune)', [PHOTOS_PER_CAR])}>
                {plans.map(p => <Cell key={p.id}>{p.price > 0 ? carsFor(p.credits, renderCost) : tr('Pour essayer')}</Cell>)}
              </Row>
              {yearly && (
                <Row label={tr("Prix par voiture, payé à l'année")}>
                  {plans.map(p => (
                    <Cell key={p.id}>{p.yearlyPrice ? <strong>{money(pricePerCar({ price: p.yearlyPrice / 12, credits: p.credits }, renderCost))}</strong> : tr('Offert')}</Cell>
                  ))}
                </Row>
              )}
              <Row label={yearly ? tr('Prix par voiture, payé au mois') : tr('Prix par voiture')}>
                {plans.map(p => {
                  const perCar = pricePerCar({ price: p.promoPrice ?? p.price, credits: p.credits }, renderCost)
                  return <Cell key={p.id}>{p.yearlyOnly ? tr("À l'année seulement") : perCar > 0 ? <strong>{money(perCar)}</strong> : tr('Offert')}</Cell>
                })}
              </Row>
              <Row label={tr('Rendus par mois')}>{plans.map(p => <Cell key={p.id}>{p.price > 0 ? Math.floor(p.credits / renderCost) : tr('{0}, une seule fois', [Math.floor(p.credits / renderCost)])}</Cell>)}</Row>
              {yearly && (
                <Row label={tr("Prix par photo, payé à l'année")}>
                  {plans.map(p => (
                    <Cell key={p.id}>{p.yearlyPrice ? perPhoto(p.yearlyPrice / 12, p.credits) : tr('Offert')}</Cell>
                  ))}
                </Row>
              )}
              <Row label={yearly ? tr('Prix par photo, payé au mois') : tr('Prix par photo')}>
                {plans.map(p => <Cell key={p.id}>{p.yearlyOnly ? tr("À l'année seulement") : p.price > 0 ? perPhoto(p.promoPrice ?? p.price, p.credits) : tr('Offert')}</Cell>)}
              </Row>
              <Row label={tr(DECORS_TEXT, [DECOR_COUNT])}>{plans.map(p => <Cell key={p.id}><Yes label={tr('Inclus')} /></Cell>)}</Row>
              <Row label={tr('Votre fond et votre logo')}>{plans.map(p => <Cell key={p.id}><Yes label={tr('Inclus')} /></Cell>)}</Row>
              <Row label={tr('Lots de 20 photos, téléchargement groupé')}>{plans.map(p => <Cell key={p.id}><Yes label={tr('Inclus')} /></Cell>)}</Row>
              <Row label={tr('Retouche en une phrase ({0})', [credits(retouchCost)])}>{plans.map(p => <Cell key={p.id}><Yes label={tr('Inclus')} /></Cell>)}</Row>
              {videoCost != null && <Row label={tr('Vidéos pour les réseaux ({0} par format)', [credits(videoCost)])}>{plans.map(p => <Cell key={p.id}><Yes label={tr('Inclus')} /></Cell>)}</Row>}
              {presentationCost != null && (
                <Row label={presentationTextCost != null
                  ? tr('Vidéo de présentation ({0} crédits, {1} avec la voix)', [presentationCost, presentationCost + presentationTextCost])
                  : tr('Vidéo de présentation ({0})', [credits(presentationCost)])}>
                  {plans.map(p => <Cell key={p.id}>{p.price === 0 && videoNeedsPaidCredits ? tr('Avec un pack ou un forfait') : <Yes label={tr('Inclus')} />}</Cell>)}
                </Row>
              )}
              <Row label={tr('Support')}>{plans.map(p => <Cell key={p.id}>{tr(SUPPORT[p.id])}</Cell>)}</Row>
            </tbody>
          </table>
        </div>

        <div className="mt-10 flex flex-col gap-5 rounded-card bg-as-ink p-6 text-white sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-display text-2xl font-extrabold">{fr(tr('Un groupe, plusieurs sites, beaucoup de volume ?'))}</h3>
            <p className="mt-2 text-as-cream/80">{tr('Un tarif sur mesure au-delà du forfait Business, et un accompagnement pour vos équipes.')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {/* The demo booking page is written in French and German only. */}
            {(locale === 'fr' || isEditionPath('/book-a-demo', locale)) && <Link href="/book-a-demo" className="btn btn-primary">{tr('Réserver une démo')}</Link>}
            <Link href="/contact?type=enterprise" className={locale === 'fr' || isEditionPath('/book-a-demo', locale) ? 'btn btn-ghost-light' : 'btn btn-primary'}>{tr('Nous écrire')}</Link>
          </div>
        </div>
      </Band>

      <Band id="faq" tone="atelier" labelledBy="faq-title">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-14">
          <SectionHeading id="faq-title" title={tr('Questions sur les tarifs')} />
          <Faq items={faq} />
        </div>
      </Band>

      <CtaBand body={tr('{0} rendus offerts à l’inscription, sans carte bancaire. Passez à un forfait quand vous voulez.', [freeRenders])} location="pricing_final" />
    </>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr className="border-b border-as-line last:border-0">
      <th scope="row" className="px-5 py-3.5 font-medium text-as-muted">{label}</th>
      {children}
    </tr>
  )
}

function Cell({ children }: { children: React.ReactNode }) {
  return <td className="px-5 py-3.5 tabular-nums">{children}</td>
}

function Yes({ label }: { label: string }) {
  return (
    <>
      <Check className="mt-0" />
      <span className="sr-only">{label}</span>
    </>
  )
}
