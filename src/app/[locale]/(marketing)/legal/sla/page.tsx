import { setRequestLocale } from 'next-intl/server'
import { legalMetadata, type LegalParams } from '@/components/legal/metadata'
import German from '../_de/sla'
import Link from 'next/link'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL } from '@/lib/site-config'

export const generateMetadata = legalMetadata('/legal/sla', {
  fr: {
    title: 'Engagement de service',
    description: "Engagement de disponibilité et de support de VirtuAuto.",
  },
  de: {
    title: 'Verfügbarkeit und Support',
    description: 'Zusagen von VirtuAuto zu Verfügbarkeit und Support.',
  },
})

export default async function SlaPage({ params }: LegalParams) {
  setRequestLocale((await params).locale)
  if ((await params).locale === 'de') return <German />
  return (
    <LegalPageLayout title="Engagement de disponibilité et de support" updated="28 juillet 2026">
      <LegalSection n="1" title="Disponibilité">
        <p>VirtuAuto s&apos;efforce de maintenir une disponibilité élevée de la plateforme, sans garantie contractuelle de taux de disponibilité.</p>
        <p>Des interruptions peuvent survenir pour cause de maintenance planifiée, de mise à jour, d&apos;incident technique ou de force majeure. VirtuAuto s&apos;efforce de limiter la durée de ces interruptions et, lorsque cela est possible, de les annoncer à l&apos;avance.</p>
      </LegalSection>

      <LegalSection n="2" title="Support">
        <p>Le support est disponible par e-mail à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> ou via le <Link href="/contact" className="text-as-amber underline underline-offset-2 hover:text-as-amber">formulaire de contact</Link>.</p>
        <p>VirtuAuto répond aux demandes dans un délai cible de 24 heures ouvrées, sans que ce délai constitue une garantie contractuelle.</p>
      </LegalSection>

      <LegalSection n="3" title="Incidents">
        <p>En cas d&apos;incident affectant significativement le service, VirtuAuto s&apos;efforce d&apos;en informer les utilisateurs concernés et de rétablir le service dans les meilleurs délais.</p>
      </LegalSection>

      <LegalSection n="4" title="Limites">
        <p>Le présent engagement décrit un objectif de service et ne se substitue pas aux limitations de responsabilité prévues par les <Link href="/legal/terms" className="text-as-amber underline underline-offset-2 hover:text-as-amber">conditions générales</Link> de VirtuAuto.</p>
      </LegalSection>

      <LegalSection n="5" title="Contact">
        <p>Toute question relative à cet engagement peut être adressée à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      </LegalSection>
    </LegalPageLayout>
  )
}
