import { H2_HOME } from '@/components/croquis/styles'
import { CALENDLY_URL } from '@/lib/site-config'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { TrackedLink } from '../_components/TrackedLink'
import { isEditionPath } from '@/i18n/routing-config'

// A slot with the team, booked on VirtuAuto's own Calendly, in the dark room, beside a car lit in the black studio. A link and not Calendly's embedded
// calendar: the embed would load its scripts and cookies on every visit to the home page, before
// any consent. /book-a-demo is written in French only, so the other editions keep the button alone.
export async function BookDemo() {
  const tr = await getTr()
  if (!CALENDLY_URL) return null
  const points = [
    tr('Votre projet d’abord : votre stock, vos annonces, vos équipes'),
    tr('Une démonstration sur vos propres photos, en direct'),
    tr('Un tarif sur mesure au-delà du forfait Business'),
  ]
  return (
    <section id="reserver" aria-labelledby="reserver-title" className="on-ink relative isolate overflow-hidden bg-as-night text-as-cream">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/compare/suv/studio-noir.webp" srcSet="/compare/suv/studio-noir-md.webp 720w, /compare/suv/studio-noir-sm.webp 1000w, /compare/suv/studio-noir.webp 2000w" sizes="(min-width: 1024px) 60vw, 75vw" alt="" width={2000} height={1500} loading="lazy" decoding="async"
        className="block w-full [mask-image:linear-gradient(#000_70%,transparent)] lg:absolute lg:right-0 lg:top-1/2 lg:-z-10 lg:w-[min(58%,60rem)] lg:-translate-y-1/2 lg:[mask-composite:intersect] lg:[mask-image:linear-gradient(90deg,transparent,#000_22%),linear-gradient(transparent,#000_12%,#000_85%,transparent)]" />
      <div className="page-container flex flex-col justify-center pb-14 lg:min-h-[38rem] lg:py-12">
        <div className="lg:w-[46%]">
          <h2 id="reserver-title" className={H2_HOME}>{fr(tr('Voyez VirtuAuto sur vos propres voitures.'))}</h2>
          <p className="mt-6 max-w-[28em] text-lg font-medium leading-snug text-as-cream md:text-[22px]">
            {fr(tr('Prenez rendez-vous avec quelqu’un de l’équipe et discutez de votre projet. 30 minutes en direct, au jour et à l’heure que vous choisissez.'))}
          </p>
        </div>
        <div className="mt-8 lg:w-5/12">
          <ul className="flex flex-col gap-3 text-base">
            {points.map(p => <li key={p} className="flex gap-3"><span className="font-bold text-as-sand" aria-hidden>✓</span>{p}</li>)}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <TrackedLink href={CALENDLY_URL} newTab ctaId="home_book_slot" label="Prendre rendez-vous" location="home_book_demo" className="btn btn-primary btn-lg">
              {tr('Prendre rendez-vous')}<span className="sr-only"> {tr('(nouvel onglet)')}</span>
            </TrackedLink>
            {(tr.locale === 'fr' || isEditionPath('/book-a-demo', tr.locale)) && (
              <TrackedLink href="/book-a-demo" ctaId="home_book_details" label="En savoir plus sur la démo" location="home_book_demo" className="btn btn-ghost-light btn-lg">
                {tr('En savoir plus sur la démo')}
              </TrackedLink>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
