import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { SITE_URL } from '@/lib/site-config'
import { getPublicPricing } from '@/lib/public-pricing'
import { PageIntro } from '@/components/site/PageIntro'
import { Band, SectionHeading } from '@/components/site/Section'
import { Faq, type FaqItem } from '@/components/site/Faq'

export const revalidate = 60

const TITLE = 'Aide'
const DESCRIPTION = "Réponses aux questions fréquentes sur VirtuAuto : crédits, rendus, retouche, facturation, données. Et comment nous écrire."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/help` },
  openGraph: { title: `${TITLE} | VirtuAuto`, description: DESCRIPTION, url: `${SITE_URL}/help`, type: 'website' },
}

// Each topic leads to the matching section of the user guide (content/guide), rather than to a
// card that goes nowhere.
const TOPICS = [
  { href: '/guide#premiers-pas', title: 'Bien démarrer', body: 'Créer son compte, confirmer son email, découvrir son espace.' },
  { href: '/guide#photographier', title: 'Bien photographier', body: 'Photos guidées, cadrage et lumière pour un rendu réussi.' },
  { href: '/guide#video-presentation', title: 'Vidéo de présentation', body: 'Les angles, les caractéristiques du véhicule et la voix.' },
  { href: '/guide#generation', title: 'Rendus et retouche', body: 'Choisir un décor, vérifier le rendu, le corriger en une phrase.' },
  { href: '/guide#brand-kit', title: 'Votre marque', body: 'Votre fond, votre logo, le kit marketing.' },
  { href: '/guide#credits', title: 'Crédits et abonnement', body: 'Ce que coûte chaque action, changer de forfait, résilier.' },
  { href: '/guide#donnees', title: 'Vos données', body: 'Conservation des photos, suppression du compte.' },
]

export default async function HelpPage() {
  const { renderCost, retouchCost, videoCost, presentationCost, presentationTextCost } = await getPublicPricing()
  const credits = (n: number) => `${n} crédit${n > 1 ? 's' : ''}`

  const faq: FaqItem[] = [
    {
      q: 'Comment fonctionnent les crédits ?',
      a: `Chaque action consomme un nombre fixe de crédits : ${credits(renderCost)} par rendu, ${credits(retouchCost)} par retouche${videoCost != null ? `, ${credits(videoCost)} par format de vidéo` : ''}${presentationCost != null ? `, ${credits(presentationCost)} par vidéo de présentation${presentationTextCost != null ? ` (${credits(presentationTextCost)} de plus avec un texte, affiché et lu par une voix)` : ''}` : ''}. Les crédits de votre forfait sont utilisés en premier, puis ceux de vos packs.`,
    },
    {
      q: 'Pourquoi mon rendu a-t-il échoué ?',
      a: "Le message affiché dit pourquoi : photo sans véhicule visible (refusée avant tout débit), service momentanément surchargé, ou délai dépassé. Dans tous les cas, le crédit d'un rendu qui échoue vous est rendu automatiquement. Réessayez avec une photo JPG, PNG ou HEIC de moins de 20 Mo, la voiture entière dans le cadre.",
    },
    {
      q: 'La voiture a changé sur le rendu : que faire ?',
      a: "Relancez le rendu ou corrigez le détail avec la retouche, en décrivant ce qui doit revenir comme sur la photo. Comme pour toute photo d'annonce, relisez le rendu avant de le publier.",
    },
    {
      q: 'Combien de temps mes rendus restent-ils disponibles ?',
      a: 'Un rendu jamais téléchargé est effacé au bout de 30 jours ; la photo d’origine reste dans votre bibliothèque. Téléchargez les rendus que vous gardez, un par un ou en un fichier zip.',
    },
    {
      q: 'Puis-je résilier à tout moment ?',
      a: 'Oui, depuis la page Facturation de votre espace, sans engagement. La résiliation prend effet à la fin de la période déjà payée.',
    },
    {
      q: 'Comment supprimer mon compte et mes données ?',
      a: "Écrivez-nous depuis la page Contact avec l'adresse de votre compte. La suppression du compte et de ses données est effectuée sous 30 jours, sauf ce que la loi impose de conserver (les factures).",
    },
  ]

  return (
    <>
      <PageIntro title="Comment pouvons-nous vous aider ?" lead="Les réponses aux questions fréquentes, et le guide d'utilisation pour aller plus loin." />

      <section aria-labelledby="themes-title" className="pb-16 sm:pb-24">
        <div className="page-container">
          <h2 id="themes-title" className="text-lg font-bold text-ink">Par thème, dans le guide d&apos;utilisation</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOPICS.map(t => (
              <li key={t.href}>
                <Link href={t.href} className="group block h-full rounded-card border border-as-line p-5 transition-colors hover:border-ink">
                  <span className="font-semibold text-ink underline-offset-4 group-hover:underline">{t.title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-as-muted">{t.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Band tone="atelier" labelledBy="faq-title">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-14">
          <SectionHeading
            id="faq-title"
            title="Questions fréquentes"
            lead={<>Vous ne trouvez pas votre réponse ? <Link href="/contact" className="font-semibold text-as-amber underline underline-offset-4">Écrivez-nous</Link>.</>}
          />
          <Faq items={faq} />
        </div>
      </Band>
    </>
  )
}
