import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { trKey } from '@/i18n/tr-core'
import { CALENDLY_URL } from '@/lib/site-config'
import { editionMetadata, editionTr, type EditionParams } from '@/lib/edition-page.server'
import { PageIntro } from '@/components/site/PageIntro'
import { Check } from '@/components/site/Section'

// In French, and in German for the German edition (GERMAN_PATHS).
const TITLE = trKey('Réserver une démo')
const DESCRIPTION = trKey(
  'Plusieurs sites, un groupe, de gros volumes ? Montrez-nous quelques-unes de vos photos : nous les passons dans VirtuAuto avec vous et étudions un tarif adapté.')

export function generateMetadata({ params }: { params: EditionParams }): Promise<Metadata> {
  return editionMetadata(params, '/book-a-demo', { title: TITLE, description: DESCRIPTION })
}

const POINTS = [
  trKey('Une démonstration sur vos propres photos, en direct'),
  trKey('Un tarif sur mesure au-delà du forfait Business'),
  trKey('Une prise en main pour vos équipes, sur un ou plusieurs sites'),
]

export default async function BookADemoPage({ params }: { params: EditionParams }) {
  setRequestLocale((await params).locale)
  const tr = await editionTr(params)
  return (
    <PageIntro
      title={tr('Voyez VirtuAuto sur vos propres voitures.')}
      lead={CALENDLY_URL
        ? tr('Choisissez un créneau de 30 minutes, ou décrivez votre besoin : nous passons quelques-unes de vos photos ensemble.')
        : tr('Vous gérez plusieurs sites, un groupe ou de gros volumes ? Décrivez votre besoin : nous vous recontactons pour organiser un appel et traiter quelques-unes de vos photos ensemble.')}
    >
      <ul className="mt-8 flex max-w-2xl flex-col gap-3 text-as-ink">
        {POINTS.map(p => (
          <li key={p} className="flex gap-3"><Check />{tr(p)}</li>
        ))}
      </ul>
      <div className="mt-10 flex flex-wrap gap-3 pb-8">
        {CALENDLY_URL ? (
          <>
            <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg">{tr('Choisir un créneau')}<span className="sr-only"> {tr('(nouvel onglet)')}</span></a>
            <Link href="/contact?type=enterprise" className="btn btn-secondary btn-lg">{tr('Décrire mon besoin')}</Link>
          </>
        ) : (
          <Link href="/contact?type=enterprise" className="btn btn-primary btn-lg">{tr('Décrire mon besoin')}</Link>
        )}
        <Link href="/signup" className="btn btn-secondary btn-lg">{tr('Essayer seul, gratuitement')}</Link>
      </div>
    </PageIntro>
  )
}
