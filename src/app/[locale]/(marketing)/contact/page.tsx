import { setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Link } from '@/i18n/routing'
import { CALENDLY_URL, CONTACT_EMAIL } from '@/lib/site-config'
import { alternatesFor, asLocale } from '@/lib/content-seo'
import { socialMeta } from '@/lib/seo'
import { getTr } from '@/i18n/tr.server'
import { PageIntro } from '@/components/site/PageIntro'
import { ContactForm } from './ContactForm'

const META = {
  fr: { title: 'Contact', description: "Une question sur VirtuAuto, un besoin pour plusieurs sites, un souci technique : écrivez-nous." },
  de: { title: 'Kontakt', description: 'Eine Frage zu VirtuAuto, Bedarf für mehrere Standorte, ein technisches Problem: Schreiben Sie uns.' },
}

interface Props { params: Promise<{ locale: string }> }

// Written in French and German; the other languages redirect to the French page (middleware.ts).
const pageLocale = async ({ params }: Props) => (asLocale((await params).locale) === 'de' ? 'de' : 'fr')

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = await pageLocale(props)
  const { title, description } = META[locale]
  const alternates = alternatesFor(locale, { fr: '/contact', de: '/contact' })
  return { title, description, alternates, ...socialMeta(await getTr(locale), { title: `${title} | VirtuAuto`, description, url: alternates.canonical as string }) }
}

const LINK = 'font-medium text-as-amber underline underline-offset-4'

export default async function ContactPage(props: Props) {
  setRequestLocale((await props.params).locale)
  if ((await pageLocale(props)) === 'de') return <GermanContact />
  return (
    <PageIntro title="Une question ? Écrivez-nous." lead="Demande commerciale, support technique ou partenariat : décrivez votre besoin, nous vous répondons par email.">
      <div className="mt-10 grid gap-12 pb-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-16">
        <Suspense fallback={null}>
          <ContactForm locale="fr" />
        </Suspense>
        <aside className="flex flex-col gap-6 text-as-muted">
          <div>
            <h2 className="font-semibold text-ink">Par email</h2>
            <p className="mt-1"><a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>{CONTACT_EMAIL}</a></p>
          </div>
          <div>
            <h2 className="font-semibold text-ink">Une question d&apos;utilisation ?</h2>
            <p className="mt-1">Le <Link href="/guide" className={LINK}>guide d&apos;utilisation</Link> et l&apos;<Link href="/help" className={LINK}>aide</Link> répondent aux plus fréquentes.</p>
          </div>
          <div>
            <h2 className="font-semibold text-ink">Plusieurs sites ?</h2>
            <p className="mt-1"><Link href="/book-a-demo" className={LINK}>Réservez une démonstration</Link> sur vos propres photos.</p>
          </div>
        </aside>
      </div>
    </PageIntro>
  )
}

// The user guide, the help and the demo page are in French only: the German page sends to the
// photo guides and to the booking page itself.
function GermanContact() {
  return (
    <PageIntro title="Eine Frage? Schreiben Sie uns." lead="Anfrage an den Vertrieb, technischer Support oder Partnerschaft: Beschreiben Sie Ihr Anliegen, wir antworten Ihnen per E-Mail.">
      <div className="mt-10 grid gap-12 pb-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-16">
        <Suspense fallback={null}>
          <ContactForm locale="de" />
        </Suspense>
        <aside className="flex flex-col gap-6 text-as-muted">
          <div>
            <h2 className="font-semibold text-ink">Per E-Mail</h2>
            <p className="mt-1"><a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>{CONTACT_EMAIL}</a></p>
          </div>
          <div>
            <h2 className="font-semibold text-ink">Tipps für bessere Fotos?</h2>
            <p className="mt-1">Unsere <Link href="/guides" className={LINK}>Foto-Ratgeber</Link> zeigen Schritt für Schritt, wie es geht.</p>
          </div>
          <div>
            <h2 className="font-semibold text-ink">Mehrere Standorte?</h2>
            <p className="mt-1"><a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className={LINK}>Buchen Sie eine Demo</a> mit Ihren eigenen Fotos.</p>
          </div>
        </aside>
      </div>
    </PageIntro>
  )
}
