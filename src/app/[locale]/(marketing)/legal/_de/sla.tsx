// The German translation of ../sla/page.tsx: any change to the French text goes here too.
import { Link } from '@/i18n/routing'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL } from '@/lib/site-config'

export default function SlaDe() {
  return (
    <LegalPageLayout locale="de" source="/legal/sla" title="Zusagen zu Verfügbarkeit und Support" updated="28. Juli 2026">
      <LegalSection n="1" title="Verfügbarkeit">
        <p>VirtuAuto bemüht sich um eine hohe Verfügbarkeit der Plattform, ohne vertraglich eine bestimmte Verfügbarkeitsquote zu garantieren.</p>
        <p>Unterbrechungen sind möglich aufgrund geplanter Wartung, Aktualisierungen, technischer Störungen oder höherer Gewalt. VirtuAuto bemüht sich, ihre Dauer zu begrenzen und sie nach Möglichkeit im Voraus anzukündigen.</p>
      </LegalSection>

      <LegalSection n="2" title="Support">
        <p>Der Support ist per E-Mail unter <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> oder über das <Link href="/contact">Kontaktformular</Link> erreichbar.</p>
        <p>VirtuAuto beantwortet Anfragen mit einer Zielzeit von 24 Stunden an Werktagen. Diese Frist ist keine vertragliche Garantie.</p>
      </LegalSection>

      <LegalSection n="3" title="Störungen">
        <p>Bei einer Störung, die den Dienst erheblich beeinträchtigt, bemüht sich VirtuAuto, die betroffenen Nutzer zu informieren und den Dienst so schnell wie möglich wiederherzustellen.</p>
      </LegalSection>

      <LegalSection n="4" title="Grenzen">
        <p>Diese Zusagen beschreiben ein Serviceziel und ersetzen nicht die Haftungsbeschränkungen in den <Link href="/legal/terms">Allgemeinen Geschäftsbedingungen</Link> von VirtuAuto.</p>
      </LegalSection>

      <LegalSection n="5" title="Kontakt">
        <p>Fragen zu diesen Zusagen können an <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> gerichtet werden.</p>
      </LegalSection>
    </LegalPageLayout>
  )
}
