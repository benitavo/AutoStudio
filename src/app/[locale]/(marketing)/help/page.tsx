import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { trKey } from '@/i18n/tr-core'
import { withNodes } from '@/i18n/tr-nodes'
import { getPublicPricing } from '@/lib/public-pricing'
import { editionMetadata, editionTr, type EditionParams } from '@/lib/edition-page.server'
import { PageIntro } from '@/components/site/PageIntro'
import { Band, SectionHeading } from '@/components/site/Section'
import { Faq, type FaqItem } from '@/components/site/Faq'

export const revalidate = 60

// In French, and in German for the German edition (GERMAN_PATHS).
const TITLE = trKey('Aide')
const DESCRIPTION = trKey("Réponses aux questions fréquentes sur VirtuAuto : crédits, rendus, retouche, facturation, données. Et comment nous écrire.")

export function generateMetadata({ params }: { params: EditionParams }): Promise<Metadata> {
  return editionMetadata(params, '/help', { title: TITLE, description: DESCRIPTION })
}

// Each topic leads to the matching section of the user guide (content/guide), rather than to a
// card that goes nowhere. The guide's anchors are the same in French and German.
const TOPICS = [
  { href: '/guide#premiers-pas', title: trKey('Bien démarrer'), body: trKey('Créer son compte, confirmer son email, découvrir son espace.') },
  { href: '/guide#photographier', title: trKey('Bien photographier'), body: trKey('Photos guidées, cadrage et lumière pour un rendu réussi.') },
  { href: '/guide#video-presentation', title: trKey('Vidéo de présentation'), body: trKey('Les images, le scénario phrase par phrase et la voix.') },
  { href: '/guide#generation', title: trKey('Rendus et retouche'), body: trKey('Choisir un décor, vérifier le rendu, le corriger en une phrase.') },
  { href: '/guide#brand-kit', title: trKey('Votre marque'), body: trKey('Votre fond, votre logo, le kit marketing.') },
  { href: '/guide#credits', title: trKey('Crédits et abonnement'), body: trKey('Ce que coûte chaque action, changer de forfait, résilier.') },
  { href: '/guide#donnees', title: trKey('Vos données'), body: trKey('Conservation des photos, suppression du compte.') },
]

export default async function HelpPage({ params }: { params: EditionParams }) {
  setRequestLocale((await params).locale)
  const tr = await editionTr(params)
  const { renderCost, retouchCost, videoCost, presentationCost, presentationTextCost } = await getPublicPricing()
  const credits = (n: number) => tr('{0} crédit{1}', [n, n > 1 ? 's' : ''])
  const costs = [
    tr('{0} par rendu', [credits(renderCost)]),
    tr('{0} par retouche', [credits(retouchCost)]),
    ...(videoCost != null ? [tr('{0} par format de vidéo', [credits(videoCost)])] : []),
    ...(presentationCost != null
      ? [presentationTextCost != null
        ? tr('{0} par vidéo de présentation ({1} de plus avec un texte, affiché et lu par une voix)', [credits(presentationCost), credits(presentationTextCost)])
        : tr('{0} par vidéo de présentation', [credits(presentationCost)])]
      : []),
  ]

  const faq: FaqItem[] = [
    {
      q: tr('Comment fonctionnent les crédits ?'),
      a: tr('Chaque action consomme un nombre fixe de crédits : {0}. Les crédits de votre forfait sont utilisés en premier, puis ceux de vos packs.', [costs.join(', ')]),
    },
    {
      q: tr('Pourquoi mon rendu a-t-il échoué ?'),
      a: tr("Le message affiché dit pourquoi : photo sans véhicule visible (refusée avant tout débit), service momentanément surchargé, ou délai dépassé. Dans tous les cas, le crédit d'un rendu qui échoue vous est rendu automatiquement. Réessayez avec une photo JPG, PNG ou HEIC de moins de 20 Mo, la voiture entière dans le cadre."),
    },
    {
      q: tr('La voiture a changé sur le rendu : que faire ?'),
      a: tr("Relancez le rendu ou corrigez le détail avec la retouche, en décrivant ce qui doit revenir comme sur la photo. Comme pour toute photo d'annonce, relisez le rendu avant de le publier."),
    },
    {
      q: tr('Combien de temps mes rendus restent-ils disponibles ?'),
      a: tr('Un rendu jamais téléchargé est effacé au bout de 30 jours ; la photo d’origine reste dans « Mes rendus ». Téléchargez les rendus que vous gardez, un par un ou en un fichier zip.'),
    },
    {
      q: tr('Puis-je résilier à tout moment ?'),
      a: tr('Oui, depuis la page Abonnement de votre espace. Au mois, sans engagement ; une année commencée n’est pas remboursée. La résiliation prend effet à la fin de la période déjà payée.'),
    },
    {
      q: tr('Comment supprimer mon compte et mes données ?'),
      a: tr("Écrivez-nous depuis la page Contact avec l'adresse de votre compte. La suppression du compte et de ses données est effectuée sous 30 jours, sauf ce que la loi impose de conserver (les factures)."),
    },
  ]

  return (
    <>
      <PageIntro title={tr('Comment pouvons-nous vous aider ?')} lead={tr("Les réponses aux questions fréquentes, et le guide d'utilisation pour aller plus loin.")} />

      <section aria-labelledby="themes-title" className="pb-16 sm:pb-24">
        <div className="page-container">
          <h2 id="themes-title" className="text-lg font-bold text-ink">{tr("Par thème, dans le guide d'utilisation")}</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOPICS.map(t => (
              <li key={t.href}>
                <Link href={t.href} className="group block h-full rounded-card border border-as-line p-5 transition-colors hover:border-ink">
                  <span className="font-semibold text-ink underline-offset-4 group-hover:underline">{tr(t.title)}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-as-muted">{tr(t.body)}</span>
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
            title={tr('Questions fréquentes')}
            lead={<>{withNodes(tr('Vous ne trouvez pas votre réponse ? {0}.'), [<Link key="contact" href="/contact" className="font-semibold text-as-amber underline underline-offset-4">{tr('Écrivez-nous')}</Link>])}</>}
          />
          <Faq items={faq} />
        </div>
      </Band>
    </>
  )
}
