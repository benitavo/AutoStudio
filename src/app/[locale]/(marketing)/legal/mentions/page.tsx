import { setRequestLocale } from 'next-intl/server'
import { legalMetadata, type LegalParams } from '@/components/legal/metadata'
import German from '../_de/mentions'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL, LEGAL_ENTITY } from '@/lib/site-config'

export const generateMetadata = legalMetadata('/legal/mentions', {
  fr: {
    title: 'Mentions légales',
    description: "Mentions légales de l'éditeur du site VirtuAuto.",
  },
  de: {
    title: 'Impressum',
    description: 'Impressum des Betreibers der Website VirtuAuto.',
  },
})

export default async function MentionsLegalesPage({ params }: LegalParams) {
  setRequestLocale((await params).locale)
  if ((await params).locale === 'de') return <German />
  return (
    <LegalPageLayout title="Mentions légales" updated="10 octobre 2026">
      <LegalSection title="Éditeur">
        <p>
          {LEGAL_ENTITY.tradeName}, entreprise individuelle
          {LEGAL_ENTITY.ownerName && <> exploitée par {LEGAL_ENTITY.ownerName}</>}
        </p>
        {LEGAL_ENTITY.taxId && <p>NIF : {LEGAL_ENTITY.taxId}</p>}
        {LEGAL_ENTITY.vat && <p>TVA : {LEGAL_ENTITY.vat}</p>}
        {LEGAL_ENTITY.publicationDirector && <p>Directeur de la publication : {LEGAL_ENTITY.publicationDirector}</p>}
      </LegalSection>

      <LegalSection title="Adresse">
        <p>
          {LEGAL_ENTITY.address.map((line, i) => <span key={i}>{line}<br /></span>)}
        </p>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>
          Vercel Inc.<br />
          440 N Barranca Ave #4133<br />
          Covina, CA 91723, États-Unis<br />
          <a href="https://vercel.com">vercel.com</a>
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </LegalSection>
    </LegalPageLayout>
  )
}
