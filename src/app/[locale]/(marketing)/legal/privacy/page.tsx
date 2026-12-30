import { setRequestLocale } from 'next-intl/server'
import { legalMetadata, type LegalParams } from '@/components/legal/metadata'
import German from '../_de/privacy'
import { Link } from '@/i18n/routing'
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout'
import { CONTACT_EMAIL } from '@/lib/site-config'

export const generateMetadata = legalMetadata('/legal/privacy', {
  fr: {
    title: 'Politique de confidentialité',
    description: 'Comment VirtuAuto collecte, utilise et protège vos données personnelles et celles de vos clients.',
  },
  de: {
    title: 'Datenschutzerklärung',
    description: 'Wie VirtuAuto Ihre personenbezogenen Daten und die Ihrer Kunden erhebt, nutzt und schützt.',
  },
})

export default async function PrivacyPage({ params }: LegalParams) {
  setRequestLocale((await params).locale)
  if ((await params).locale === 'de') return <German />
  return (
    <LegalPageLayout title="Politique de confidentialité" updated="10 octobre 2026">
      <LegalSection title="Résumé">
        <p>
          En utilisant VirtuAuto, l&apos;utilisateur accepte que les données strictement nécessaires au
          fonctionnement de la plateforme soient traitées afin :
        </p>
        <ul>
          <li>de créer le compte ;</li>
          <li>de générer les rendus ;</li>
          <li>de gérer les abonnements ;</li>
          <li>d&apos;assurer le support ;</li>
          <li>d&apos;améliorer le service.</li>
        </ul>
        <p><strong className="text-as-muted font-semibold">VirtuAuto ne vend jamais les données personnelles de ses utilisateurs.</strong></p>
      </LegalSection>

      <LegalSection title="Quelles données sont collectées">
        <p>VirtuAuto respecte le Règlement Général sur la Protection des Données (RGPD). Les données traitées peuvent comprendre notamment :</p>
        <ul>
          <li>nom ;</li>
          <li>adresse e-mail ;</li>
          <li>numéro de téléphone, demandé à l&apos;inscription pour vous aider à démarrer ;</li>
          <li>informations de connexion ;</li>
          <li>photographies importées ;</li>
          <li>historique des générations ;</li>
          <li>informations relatives aux abonnements.</li>
        </ul>
        <p>Les données bancaires sont exclusivement traitées par Stripe — VirtuAuto n&apos;y a jamais accès.</p>
      </LegalSection>

      <LegalSection title="Utilisation de vos photos">
        <p>Les images envoyées par l&apos;utilisateur sont utilisées uniquement afin de produire les rendus demandés.</p>
        <p>Selon la fonctionnalité utilisée, elles peuvent être transmises de manière sécurisée à Google Gemini pour permettre la génération des contenus.</p>
        <p>VirtuAuto ne revendique aucun droit de propriété sur les photographies importées, et ne les utilise ni pour entraîner des modèles d&apos;IA, ni pour toute autre finalité que la génération demandée.</p>
      </LegalSection>

      <LegalSection title="Prestataires">
        <p>VirtuAuto utilise différents prestataires techniques, qui ne traitent que les données nécessaires à la fourniture du service :</p>
        <ul>
          <li>Google Gemini pour la génération de contenus IA ;</li>
          <li>Stripe pour les paiements ;</li>
          <li>Vercel pour l&apos;hébergement du site et le stockage des photographies et rendus ;</li>
          <li>notre hébergeur de base de données (PostgreSQL) pour les données de compte ;</li>
          <li>Resend pour l&apos;envoi des e-mails liés au compte ;</li>
          <li>Shotstack pour le montage des vidéos du kit marketing ;</li>
          <li>PostHog pour la mesure d&apos;audience et Meta pour la mesure publicitaire, lorsqu&apos;ils sont activés.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Durée de conservation">
        <p>Les données sont conservées uniquement pendant la durée nécessaire :</p>
        <ul>
          <li>au fonctionnement du service ;</li>
          <li>au respect des obligations légales ;</li>
          <li>à la gestion de la relation client.</li>
        </ul>
        <p>
          Les rendus non téléchargés sont supprimés 30 jours après leur création. La suppression du compte et de
          ses données peut être demandée à tout moment à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> ;
          elle est effectuée sous 30 jours, à l&apos;exception des données que la loi impose de conserver (factures).
        </p>
      </LegalSection>

      <LegalSection title="Vos droits">
        <p>Conformément au RGPD, chaque utilisateur peut demander :</p>
        <ul>
          <li>l&apos;accès à ses données ;</li>
          <li>leur rectification ;</li>
          <li>leur suppression ;</li>
          <li>leur limitation ;</li>
          <li>leur portabilité ;</li>
          <li>ou s&apos;opposer à certains traitements.</li>
        </ul>
        <p>Toute demande peut être adressée à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      </LegalSection>

      <LegalSection title="Sécurité">
        <p>VirtuAuto met en œuvre des mesures techniques et organisationnelles raisonnables afin de protéger les données contre toute perte, accès non autorisé ou divulgation. Aucun système ne pouvant garantir une sécurité absolue, une protection totale contre tous les risques ne peut être garantie.</p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          Le site utilise des cookies techniques et de mesure d&apos;audience — voir notre{' '}
          <Link href="/legal/cookies" className="text-as-amber underline underline-offset-2 hover:text-as-amber">politique de cookies</Link>.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Pour toute question relative à vos données, écrivez à{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Le détail contractuel complet
          figure dans nos <Link href="/legal/terms" className="text-as-amber underline underline-offset-2 hover:text-as-amber">conditions générales</Link>.
        </p>
      </LegalSection>
    </LegalPageLayout>
  )
}
