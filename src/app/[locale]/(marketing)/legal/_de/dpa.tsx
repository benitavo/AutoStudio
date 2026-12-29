// The German translation of ../dpa/page.tsx: any change to the French text goes here too.
import { Link } from '@/i18n/routing'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL } from '@/lib/site-config'

export default function DpaDe() {
  return (
    <LegalPageLayout locale="de" source="/legal/dpa" title="Vereinbarung zur Auftragsverarbeitung (AVV)" updated="6. Oktober 2026">
      <LegalSection n="1" title="Gegenstand">
        <p>Diese Vereinbarung regelt, unter welchen Bedingungen VirtuAuto im Auftrag seiner gewerblichen Nutzer („der Kunde“) die personenbezogenen Daten verarbeitet, die in den über die Plattform übermittelten Fotos und Informationen enthalten sind.</p>
        <p>Sie ergänzt die <Link href="/legal/terms">Allgemeinen Geschäftsbedingungen</Link> von VirtuAuto und gilt ab der Nutzung des Dienstes.</p>
      </LegalSection>

      <LegalSection n="2" title="Stellung der Parteien">
        <p>Für die Daten, die der Kunde VirtuAuto im Rahmen seiner beruflichen Tätigkeit übermittelt (zum Beispiel Fotos von Fahrzeugen aus dem eigenen Bestand), ist der Kunde Verantwortlicher und VirtuAuto Auftragsverarbeiter im Sinne der DSGVO.</p>
      </LegalSection>

      <LegalSection n="3" title="Art und Zweck der Verarbeitung">
        <p>VirtuAuto verarbeitet die Daten nur, um:</p>
        <ul>
          <li>die vom Kunden angeforderten Renderings, Retuschen und Videos zu erzeugen;</li>
          <li>Betrieb, Sicherheit und Support des Dienstes zu gewährleisten;</li>
          <li>geltende gesetzliche Pflichten zu erfüllen.</li>
        </ul>
      </LegalSection>

      <LegalSection n="4" title="Betroffene Datenkategorien">
        <p>Zu den verarbeiteten Daten können insbesondere gehören:</p>
        <ul>
          <li>die vom Kunden hochgeladenen Fotos;</li>
          <li>die erzeugten Renderings, Retuschen und Videos;</li>
          <li>die Konto- und Rechnungsdaten des Kunden;</li>
          <li>die Kontaktdaten und Nachrichten, die Käufer auf den vom Kunden veröffentlichten Fahrzeugseiten hinterlassen (Name, Telefon, E-Mail, Nachricht), höchstens 12 Monate gespeichert.</li>
        </ul>
        <p>VirtuAuto kennt die Identität der Personen nicht, die auf den hochgeladenen Fotos gegebenenfalls zu sehen sind, und nimmt keine Identifizierung vor.</p>
      </LegalSection>

      <LegalSection n="5" title="Weitere Auftragsverarbeiter">
        <p>Zur Erbringung des Dienstes setzt VirtuAuto folgende weitere Auftragsverarbeiter ein:</p>
        <ul>
          <li>Google Gemini, für die Erstellung von Inhalten durch künstliche Intelligenz;</li>
          <li>Stripe, für die Zahlungsabwicklung;</li>
          <li>Vercel, für das Hosting der Plattform und die Speicherung der Fotos und Renderings;</li>
          <li>den Hoster der Datenbank (PostgreSQL) der Plattform;</li>
          <li>Resend, für den Versand der Transaktions-E-Mails;</li>
          <li>Shotstack, für den Schnitt der Videos des Marketing-Kits.</li>
        </ul>
        <p>Diese Dienstleister erhalten nur die Daten, die für ihre Aufgabe unbedingt erforderlich sind, und unterliegen gleichwertigen Vertraulichkeits- und Sicherheitspflichten.</p>
      </LegalSection>

      <LegalSection n="6" title="Sicherheit">
        <p>VirtuAuto trifft angemessene technische und organisatorische Maßnahmen, um die Daten vor Verlust, unbefugtem Zugriff oder Offenlegung zu schützen, insbesondere die Verschlüsselung der Kommunikation und die Zugriffskontrolle auf Produktionsdaten.</p>
      </LegalSection>

      <LegalSection n="7" title="Unterstützung des Kunden">
        <p>VirtuAuto unterstützt den Kunden in angemessenem Umfang bei der Erfüllung seiner eigenen Pflichten nach der DSGVO: Beantwortung von Anträgen betroffener Personen, Meldung von Datenschutzverletzungen und gegebenenfalls Datenschutz-Folgenabschätzungen.</p>
      </LegalSection>

      <LegalSection n="8" title="Verletzung des Schutzes personenbezogener Daten">
        <p>Bei einer Verletzung des Schutzes personenbezogener Daten, die Daten des Kunden betrifft, informiert VirtuAuto den Kunden unverzüglich, nachdem ihm die Verletzung bekannt geworden ist.</p>
      </LegalSection>

      <LegalSection n="9" title="Dauer und Verbleib der Daten">
        <p>Die Daten werden für die Dauer des Kundenkontos gespeichert und nach der Kündigung innerhalb einer angemessenen Frist gelöscht oder anonymisiert, sofern keine längere gesetzliche Aufbewahrungspflicht besteht.</p>
      </LegalSection>

      <LegalSection n="10" title="Kontakt">
        <p>Bei Fragen zu dieser Vereinbarung oder zum Schutz Ihrer Daten schreiben Sie an <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Siehe auch unsere <Link href="/legal/privacy">Datenschutzerklärung</Link>.</p>
      </LegalSection>
    </LegalPageLayout>
  )
}
