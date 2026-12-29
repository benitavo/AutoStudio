// The German translation of ../cookies/page.tsx: any change to the French text goes here too.
import { Link } from '@/i18n/routing'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL } from '@/lib/site-config'

export default function CookiesDe() {
  return (
    <LegalPageLayout locale="de" source="/legal/cookies" title="Cookie-Richtlinie" updated="10. Oktober 2026">
      <LegalSection title="Zusammenfassung">
        <p>Die Website verwendet technische Cookies, die für ihren Betrieb unerlässlich sind, und nur mit Ihrer Einwilligung Cookies zur Reichweitenmessung und Marketing-Cookies.</p>
      </LegalSection>

      <LegalSection title="Verwendete Cookies">
        <ul>
          <li><strong>Notwendig</strong> (immer aktiv): Anmeldesitzung und Sicherheit (Auth.js) sowie Speicherung Ihrer Cookie-Auswahl (<code>virtuauto_consent</code>, 6 Monate).</li>
          <li><strong>Reichweitenmessung</strong> (mit Einwilligung): PostHog, für Besuchsstatistiken und die Aufzeichnung der Sitzungen, wobei Eingabefelder maskiert sind.</li>
          <li><strong>Marketing</strong> (mit Einwilligung): Meta (Facebook) Pixel, um die Wirksamkeit unserer Werbung zu messen. Führt zu einer Datenübermittlung an Meta.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Warum wir Cookies verwenden">
        <p>VirtuAuto verwendet Cookies, um:</p>
        <ul>
          <li>den Betrieb der Website sicherzustellen;</li>
          <li>die Sitzung des Nutzers aufrechtzuerhalten;</li>
          <li>die Reichweite zu messen;</li>
          <li>den Dienst zu verbessern.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Ihre Wahl">
        <p>Cookies, die für den Betrieb der Website unbedingt erforderlich sind, benötigen keine Einwilligung. Alle anderen werden erst nach Ihrer Zustimmung gesetzt, die Sie Kategorie für Kategorie im Banner bei Ihrem ersten Besuch geben. Sie können diese Wahl jederzeit über den Link „Cookies verwalten“ am Ende jeder Seite ändern oder widerrufen und die Cookies in den Einstellungen Ihres Browsers löschen. Spätestens alle 6 Monate werden Sie erneut nach Ihrer Wahl gefragt.</p>
      </LegalSection>

      <LegalSection title="Kontakt">
        <p>Bei Fragen schreiben Sie an <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Siehe auch unsere <Link href="/legal/privacy">Datenschutzerklärung</Link>.</p>
      </LegalSection>
    </LegalPageLayout>
  )
}
