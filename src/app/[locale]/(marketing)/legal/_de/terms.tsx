// The German translation of ../terms/page.tsx: any change to the French text goes here too.
import { Link } from '@/i18n/routing'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL, LEGAL_ENTITY } from '@/lib/site-config'
import { VAT_DE } from './vat'

export default function TermsDe() {
  return (
    <LegalPageLayout locale="de" source="/legal/terms" title="Allgemeine Nutzungs- und Verkaufsbedingungen" updated="10. Oktober 2026">
      <LegalSection n="1" title="Anbieter">
        <p>
          VirtuAuto wird von einem Einzelunternehmen betrieben
          {LEGAL_ENTITY.ownerName && <> ({LEGAL_ENTITY.ownerName})</>}.
        </p>
        {LEGAL_ENTITY.taxId && <p>Steuernummer (NIF): {LEGAL_ENTITY.taxId}</p>}
        {VAT_DE && <p>Umsatzsteuer: {VAT_DE}</p>}
        <p>
          <strong>Anschrift:</strong><br />
          {LEGAL_ENTITY.address.map((line, i) => <span key={i}>{line.replace('Lisbonne', 'Lissabon')}<br /></span>)}
        </p>
        <p><strong>Kontakt:</strong> <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </LegalSection>

      <LegalSection n="2" title="Gegenstand des Dienstes">
        <p>VirtuAuto ist eine SaaS-Plattform für gewerbliche Anbieter der Automobilbranche. Mithilfe künstlicher Intelligenz lassen sich damit die Hintergründe von Fahrzeugfotos ersetzen, die der Nutzer bereitstellt, diese Renderings retuschieren und daraus Marketinginhalte erstellen (kurze Videos, Texte für soziale Netzwerke).</p>
      </LegalSection>

      <LegalSection n="3" title="Annahme">
        <p>Mit der Nutzung von VirtuAuto werden die vorliegenden Bedingungen vorbehaltlos angenommen.</p>
        <p>Nimmt der Nutzer diese Bedingungen nicht an, darf er den Dienst nicht nutzen.</p>
      </LegalSection>

      <LegalSection n="4" title="Nutzerkonto">
        <p>Der Nutzer ist verantwortlich:</p>
        <ul>
          <li>für die bei der Registrierung gemachten Angaben;</li>
          <li>für die Vertraulichkeit seiner Zugangsdaten;</li>
          <li>für alle Aktivitäten, die über sein Konto erfolgen.</li>
        </ul>
        <p>VirtuAuto kann ein Konto bei Betrug, missbräuchlicher Nutzung, Hackingversuchen oder Verstößen gegen die vorliegenden Bedingungen sperren oder löschen.</p>
      </LegalSection>

      <LegalSection n="5" title="Nutzung des Dienstes">
        <p>Der Nutzer sichert zu:</p>
        <ul>
          <li>dass er über die nötigen Rechte an den hochgeladenen Fotos verfügt;</li>
          <li>dass er keine rechtswidrigen, verleumderischen oder hasserfüllten Inhalte und keine Inhalte hochlädt, die Rechte Dritter verletzen;</li>
          <li>dass er VirtuAuto nur im gesetzlichen Rahmen nutzt.</li>
        </ul>
        <p>Es ist untersagt, technische Beschränkungen zu umgehen oder den Betrieb des Dienstes zu stören oder dies zu versuchen.</p>
      </LegalSection>

      <LegalSection n="6" title="Künstliche Intelligenz">
        <p>VirtuAuto nutzt zur Erstellung der angeforderten Inhalte insbesondere die KI-Modelle von Google Gemini.</p>
        <p>Die Ergebnisse werden automatisch erzeugt und können Fehler, Ungenauigkeiten oder Abweichungen von den Erwartungen enthalten.</p>
        <p>Vor jeder Veröffentlichung prüft der Nutzer, ob jedes Rendering das Fahrzeug getreu wiedergibt (Zustand, Farbe, Ausstattung, Kennzeichen): Die Renderings sind weder eine vertragliche Beschreibung des Fahrzeugs noch eine Ergebnisgarantie.</p>
        <p>Der Nutzer bleibt allein verantwortlich für die Verwendung der erzeugten Inhalte, insbesondere in seinen Inseraten.</p>
      </LegalSection>

      <LegalSection n="7" title="Geistiges Eigentum">
        <p>VirtuAuto bleibt Inhaber:</p>
        <ul>
          <li>der Software;</li>
          <li>der Website;</li>
          <li>des Logos;</li>
          <li>der Benutzeroberfläche;</li>
          <li>der Funktionen.</li>
        </ul>
        <p>Die hochgeladenen Fotos bleiben Eigentum ihrer Urheber.</p>
        <p>Unter Wahrung der Rechte Dritter und der vorliegenden Bedingungen darf der Nutzer die erzeugten Inhalte im Rahmen seiner beruflichen Tätigkeit frei verwenden.</p>
      </LegalSection>

      <LegalSection n="8" title="Preise und Abonnements">
        <p>Die Preise sind auf der Website angegeben.</p>
        <p>Abonnements verlängern sich automatisch bis zu ihrer Kündigung.</p>
        <p>Der Nutzer kann sein Abonnement jederzeit in seinem Kundenbereich kündigen.</p>
        <p>Die Kündigung wird zum Ende des bereits bezahlten Zeitraums wirksam.</p>
        <p>Für einen bereits begonnenen Zeitraum erfolgt keine Erstattung, soweit nicht zwingende gesetzliche Vorschriften etwas anderes bestimmen.</p>
      </LegalSection>

      <LegalSection n="9" title="Zahlung">
        <p>Zahlungen werden ausschließlich über Stripe abgewickelt.</p>
        <p>VirtuAuto hat zu keinem Zeitpunkt Zugriff auf Kartennummern.</p>
        <p>Schlägt eine Zahlung fehl, kann der Zugang zu den kostenpflichtigen Funktionen gesperrt werden.</p>
      </LegalSection>

      <LegalSection n="10" title="Verfügbarkeit">
        <p>VirtuAuto bemüht sich um eine größtmögliche Verfügbarkeit.</p>
        <p>Eine ständige Verfügbarkeit wird jedoch nicht garantiert.</p>
        <p>Unterbrechungen sind möglich aufgrund von:</p>
        <ul>
          <li>Wartung;</li>
          <li>Aktualisierungen;</li>
          <li>technischen Störungen;</li>
          <li>höherer Gewalt.</li>
        </ul>
      </LegalSection>

      <LegalSection n="11" title="Haftungsbeschränkung">
        <p>Im gesetzlich zulässigen Rahmen haftet VirtuAuto insbesondere nicht für:</p>
        <ul>
          <li>Betriebsausfälle;</li>
          <li>den Verlust von Kunden;</li>
          <li>eine falsche Auslegung der Renderings;</li>
          <li>die Verwendung der Renderings durch den Nutzer, insbesondere in seinen Inseraten;</li>
          <li>indirekte oder immaterielle Schäden.</li>
        </ul>
        <p>Die Haftung von VirtuAuto ist auf den Betrag begrenzt, den der Nutzer in den letzten zwölf Monaten tatsächlich gezahlt hat.</p>
      </LegalSection>

      <LegalSection n="12" title="Datenschutz">
        <p>VirtuAuto beachtet die Datenschutz-Grundverordnung (DSGVO).</p>
        <p>Zu den Daten können insbesondere gehören:</p>
        <ul>
          <li>Name;</li>
          <li>E-Mail-Adresse;</li>
          <li>Anmeldedaten;</li>
          <li>hochgeladene Fotos;</li>
          <li>Verlauf der Erstellungen;</li>
          <li>Angaben zu den Abonnements.</li>
        </ul>
        <p>Bankdaten werden ausschließlich von Stripe verarbeitet.</p>
        <p>Einzelheiten zu den Verarbeitungen finden Sie in unserer <Link href="/legal/privacy">Datenschutzerklärung</Link>.</p>
      </LegalSection>

      <LegalSection n="13" title="Verwendung der Bilder">
        <p>Die vom Nutzer übermittelten Bilder werden nur verwendet, um die angeforderten Renderings zu erstellen.</p>
        <p>Je nach genutzter Funktion können sie auf sicherem Weg an Google Gemini übermittelt werden, um die Inhalte zu erzeugen.</p>
        <p>VirtuAuto erhebt keinen Eigentumsanspruch an den hochgeladenen Fotos.</p>
      </LegalSection>

      <LegalSection n="14" title="Dienstleister">
        <p>VirtuAuto arbeitet mit verschiedenen technischen Dienstleistern, insbesondere:</p>
        <ul>
          <li>Google Gemini für die Erstellung von KI-Inhalten;</li>
          <li>Stripe für die Zahlungen;</li>
          <li>den Hosting- und Infrastrukturdiensten, die für den Betrieb der Plattform nötig sind.</li>
        </ul>
        <p>Diese Dienstleister verarbeiten nur die Daten, die für die Erbringung des Dienstes erforderlich sind.</p>
      </LegalSection>

      <LegalSection n="15" title="Speicherung der Daten">
        <p>Die Daten werden nur so lange gespeichert, wie es nötig ist:</p>
        <ul>
          <li>für den Betrieb des Dienstes;</li>
          <li>zur Erfüllung gesetzlicher Pflichten;</li>
          <li>zur Pflege der Kundenbeziehung.</li>
        </ul>
      </LegalSection>

      <LegalSection n="16" title="Rechte der Nutzer">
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

      <LegalSection n="17" title="Cookies">
        <p>VirtuAuto verwendet Cookies, um:</p>
        <ul>
          <li>den Betrieb der Website sicherzustellen;</li>
          <li>die Sitzung des Nutzers aufrechtzuerhalten;</li>
          <li>die Reichweite zu messen;</li>
          <li>den Dienst zu verbessern.</li>
        </ul>
        <p>Nicht notwendige Cookies erfordern die Einwilligung des Nutzers, soweit die Vorschriften dies verlangen. Siehe unsere <Link href="/legal/cookies">Cookie-Richtlinie</Link>.</p>
      </LegalSection>

      <LegalSection n="18" title="Sicherheit">
        <p>VirtuAuto trifft angemessene technische und organisatorische Maßnahmen, um die Daten vor Verlust, unbefugtem Zugriff oder Offenlegung zu schützen.</p>
        <p>Da kein IT-System absolute Sicherheit garantieren kann, kann VirtuAuto jedoch keinen vollständigen Schutz vor allen Risiken zusichern.</p>
      </LegalSection>

      <LegalSection n="19" title="Sperrung oder Kündigung">
        <p>VirtuAuto kann ein Konto sofort sperren bei:</p>
        <ul>
          <li>betrügerischer Nutzung;</li>
          <li>Hackingversuchen;</li>
          <li>Nichtzahlung;</li>
          <li>Verstößen gegen die vorliegenden Bedingungen.</li>
        </ul>
      </LegalSection>

      <LegalSection n="20" title="Änderung der Bedingungen">
        <p>Die vorliegenden Bedingungen können jederzeit geändert werden.</p>
        <p>Maßgeblich ist die auf der Website veröffentlichte Fassung.</p>
      </LegalSection>

      <LegalSection n="21" title="Anwendbares Recht">
        <p>Die vorliegenden Bedingungen unterliegen portugiesischem Recht.</p>
        <p>Die Parteien verpflichten sich, vor jedem gerichtlichen Verfahren eine gütliche Einigung anzustreben.</p>
      </LegalSection>

      <LegalSection n="22" title="Kontakt">
        <p>Fragen können an <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> gerichtet werden.</p>
      </LegalSection>
    </LegalPageLayout>
  )
}
