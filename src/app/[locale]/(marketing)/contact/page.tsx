import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Link } from '@/i18n/routing'
import { SITE_URL, CONTACT_EMAIL } from '@/lib/site-config'
import { PageIntro } from '@/components/site/PageIntro'
import { ContactForm } from './ContactForm'

const TITLE = 'Contact'
const DESCRIPTION = "Une question sur VirtuAuto, un besoin pour plusieurs sites, un souci technique : écrivez-nous."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/contact` },
  openGraph: { title: `${TITLE} | VirtuAuto`, description: DESCRIPTION, url: `${SITE_URL}/contact`, type: 'website' },
}

export default function ContactPage() {
  return (
    <PageIntro title="Une question ? Écrivez-nous." lead="Demande commerciale, support technique ou partenariat : décrivez votre besoin, nous vous répondons par email.">
      <div className="mt-10 grid gap-12 pb-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-16">
        <Suspense fallback={null}>
          <ContactForm />
        </Suspense>
        <aside className="flex flex-col gap-6 text-as-muted">
          <div>
            <h2 className="font-semibold text-ink">Par email</h2>
            <p className="mt-1"><a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-as-amber underline underline-offset-4">{CONTACT_EMAIL}</a></p>
          </div>
          <div>
            <h2 className="font-semibold text-ink">Une question d&apos;utilisation ?</h2>
            <p className="mt-1">Le <Link href="/guide" className="font-medium text-as-amber underline underline-offset-4">guide d&apos;utilisation</Link> et l&apos;<Link href="/help" className="font-medium text-as-amber underline underline-offset-4">aide</Link> répondent aux plus fréquentes.</p>
          </div>
          <div>
            <h2 className="font-semibold text-ink">Plusieurs sites ?</h2>
            <p className="mt-1"><Link href="/book-a-demo" className="font-medium text-as-amber underline underline-offset-4">Réservez une démonstration</Link> sur vos propres photos.</p>
          </div>
        </aside>
      </div>
    </PageIntro>
  )
}
