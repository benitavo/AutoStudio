import type { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { SITE_URL, CALENDLY_URL } from '@/lib/site-config'
import { PageIntro } from '@/components/site/PageIntro'
import { Check } from '@/components/site/Section'

const TITLE = 'Réserver une démo'
const DESCRIPTION =
  'Plusieurs sites, un groupe, de gros volumes ? Montrez-nous quelques-unes de vos photos : nous les passons dans VirtuAuto avec vous et étudions un tarif adapté.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/book-a-demo` },
  openGraph: { title: `${TITLE} | VirtuAuto`, description: DESCRIPTION, url: `${SITE_URL}/book-a-demo`, type: 'website' },
}

const POINTS = [
  'Une démonstration sur vos propres photos, en direct',
  'Un tarif sur mesure au-delà du forfait Business',
  "Une prise en main pour vos équipes, sur un ou plusieurs sites",
]

export default function BookADemoPage() {
  return (
    <PageIntro
      title="Voyez VirtuAuto sur vos propres voitures."
      lead="Vous gérez plusieurs sites, un groupe ou de gros volumes ? Décrivez votre besoin : nous vous recontactons pour organiser un appel et traiter quelques-unes de vos photos ensemble."
    >
      <ul className="mt-8 flex max-w-2xl flex-col gap-3 text-as-ink">
        {POINTS.map(p => (
          <li key={p} className="flex gap-3"><Check />{p}</li>
        ))}
      </ul>
      <div className="mt-10 flex flex-wrap gap-3 pb-8">
        {CALENDLY_URL ? (
          <>
            <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg">Choisir un créneau<span className="sr-only"> (nouvel onglet)</span></a>
            <Link href="/contact?type=enterprise" className="btn btn-secondary btn-lg">Décrire mon besoin</Link>
          </>
        ) : (
          <Link href="/contact?type=enterprise" className="btn btn-primary btn-lg">Décrire mon besoin</Link>
        )}
        <Link href="/signup" className="btn btn-secondary btn-lg">Essayer seul, gratuitement</Link>
      </div>
    </PageIntro>
  )
}
