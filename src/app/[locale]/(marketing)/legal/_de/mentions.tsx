// The German translation of ../mentions/page.tsx: any change to the French text goes here too.
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL, LEGAL_ENTITY } from '@/lib/site-config'
import { VAT_DE } from './vat'

export default function ImpressumDe() {
  return (
    <LegalPageLayout locale="de" source="/legal/mentions" title="Impressum" updated="10. Oktober 2026">
      <LegalSection title="Anbieter">
        <p>
          {LEGAL_ENTITY.tradeName}, Einzelunternehmen
          {LEGAL_ENTITY.ownerName && <>, betrieben von {LEGAL_ENTITY.ownerName}</>}
        </p>
        {LEGAL_ENTITY.taxId && <p>Steuernummer (NIF): {LEGAL_ENTITY.taxId}</p>}
        {VAT_DE && <p>Umsatzsteuer: {VAT_DE}</p>}
        {LEGAL_ENTITY.publicationDirector && <p>Verantwortlich für den Inhalt: {LEGAL_ENTITY.publicationDirector}</p>}
      </LegalSection>

      <LegalSection title="Anschrift">
        <p>
          {LEGAL_ENTITY.address.map((line, i) => <span key={i}>{line.replace('Lisbonne', 'Lissabon')}<br /></span>)}
        </p>
      </LegalSection>

      <LegalSection title="Hosting">
        <p>
          Vercel Inc.<br />
          440 N Barranca Ave #4133<br />
          Covina, CA 91723, USA<br />
          <a href="https://vercel.com">vercel.com</a>
        </p>
      </LegalSection>

      <LegalSection title="Kontakt">
        <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </LegalSection>
    </LegalPageLayout>
  )
}
