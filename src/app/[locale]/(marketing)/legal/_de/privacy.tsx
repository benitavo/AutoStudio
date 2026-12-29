// The German translation of ../privacy/page.tsx: any change to the French text goes here too.
import { Link } from '@/i18n/routing'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL } from '@/lib/site-config'

export default function PrivacyDe() {
  return (
    <LegalPageLayout locale="de" source="/legal/privacy" title="Datenschutzerklärung" updated="10. Oktober 2026">
      <LegalSection title="Zusammenfassung">
        <p>Mit der Nutzung von VirtuAuto akzeptiert der Nutzer, dass die für den Betrieb der Plattform unbedingt erforderlichen Daten verarbeitet werden, um:</p>
        <ul>
          <li>das Konto zu erstellen;</li>
          <li>die Renderings zu erzeugen;</li>
          <li>die Abonnements zu verwalten;</li>
          <li>Support zu leisten;</li>
          <li>den Dienst zu verbessern.</li>
        </ul>
        <p><strong>VirtuAuto verkauft niemals personenbezogene Daten seiner Nutzer.</strong></p>
      </LegalSection>

      <LegalSection title="Welche Daten erhoben werden">
        <p>VirtuAuto beachtet die Datenschutz-Grundverordnung (DSGVO). Zu den verarbeiteten Daten können insbesondere gehören:</p>
        <ul>
          <li>Name;</li>
          <li>E-Mail-Adresse;</li>
          <li>Telefonnummer, die bei der Registrierung abgefragt wird, um Ihnen den Einstieg zu erleichtern;</li>
          <li>Anmeldedaten;</li>
          <li>hochgeladene Fotos;</li>
          <li>Verlauf der Erstellungen;</li>
          <li>Angaben zu den Abonnements.</li>
        </ul>
        <p>Bankdaten werden ausschließlich von Stripe verarbeitet. VirtuAuto hat darauf keinen Zugriff.</p>
      </LegalSection>

      <LegalSection title="Verwendung Ihrer Fotos">
        <p>Die vom Nutzer übermittelten Bilder werden nur verwendet, um die angeforderten Renderings zu erstellen.</p>
        <p>Je nach genutzter Funktion können sie auf sicherem Weg an Google Gemini übermittelt werden, um die Inhalte zu erzeugen.</p>
        <p>VirtuAuto erhebt keinen Eigentumsanspruch an den hochgeladenen Fotos und verwendet sie weder zum Trainieren von KI-Modellen noch zu einem anderen Zweck als der angeforderten Erstellung.</p>
      </LegalSection>

      <LegalSection title="Dienstleister">
        <p>VirtuAuto arbeitet mit verschiedenen technischen Dienstleistern, die nur die für die Erbringung des Dienstes erforderlichen Daten verarbeiten:</p>
        <ul>
          <li>Google Gemini für die Erstellung von KI-Inhalten;</li>
          <li>Stripe für die Zahlungen;</li>
          <li>Vercel für das Hosting der Website und die Speicherung der Fotos und Renderings;</li>
          <li>unser Datenbank-Hoster (PostgreSQL) für die Kontodaten;</li>
          <li>Resend für den Versand der E-Mails zum Konto;</li>
          <li>Shotstack für den Schnitt der Videos des Marketing-Kits;</li>
          <li>PostHog für die Reichweitenmessung und Meta für die Werbemessung, sofern sie aktiviert sind.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Speicherdauer">
        <p>Die Daten werden nur so lange gespeichert, wie es nötig ist:</p>
        <ul>
          <li>für den Betrieb des Dienstes;</li>
          <li>zur Erfüllung gesetzlicher Pflichten;</li>
          <li>zur Pflege der Kundenbeziehung.</li>
        </ul>
        <p>Nicht heruntergeladene Renderings werden 30 Tage nach ihrer Erstellung gelöscht. Die Löschung des Kontos und seiner Daten kann jederzeit unter <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> verlangt werden. Sie erfolgt innerhalb von 30 Tagen, ausgenommen Daten, die gesetzlich aufbewahrt werden müssen (Rechnungen).</p>
      </LegalSection>

      <LegalSection title="Ihre Rechte">
        <p>Nach der DSGVO kann jeder Nutzer verlangen:</p>
        <ul>
          <li>Auskunft über die eigenen Daten;</li>
          <li>Berichtigung;</li>
          <li>Löschung;</li>
          <li>Einschränkung der Verarbeitung;</li>
          <li>Datenübertragbarkeit;</li>
          <li>oder bestimmten Verarbeitungen widersprechen.</li>
        </ul>
        <p>Anfragen können an <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> gerichtet werden.</p>
      </LegalSection>

      <LegalSection title="Sicherheit">
        <p>VirtuAuto trifft angemessene technische und organisatorische Maßnahmen, um die Daten vor Verlust, unbefugtem Zugriff oder Offenlegung zu schützen. Da kein System absolute Sicherheit garantieren kann, lässt sich ein vollständiger Schutz vor allen Risiken nicht zusichern.</p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>Die Website verwendet technische Cookies und Cookies zur Reichweitenmessung: siehe unsere <Link href="/legal/cookies">Cookie-Richtlinie</Link>.</p>
      </LegalSection>

      <LegalSection title="Kontakt">
        <p>Bei Fragen zu Ihren Daten schreiben Sie an <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Die vollständigen vertraglichen Einzelheiten stehen in unseren <Link href="/legal/terms">Allgemeinen Geschäftsbedingungen</Link>.</p>
      </LegalSection>
    </LegalPageLayout>
  )
}
