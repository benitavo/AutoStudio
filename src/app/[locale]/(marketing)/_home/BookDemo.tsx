import { cn } from '@/lib/utils'
import { H2 } from '@/components/croquis/styles'
import { CALENDLY_URL } from '@/lib/site-config'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { TrackedLink } from '../_components/TrackedLink'
import { isEditionPath } from '@/i18n/routing-config'

// A slot with the team, booked on VirtuAuto's own Calendly, on an ink band above the prices. A link and not Calendly's embedded
// calendar: the embed would load its scripts and cookies on every visit to the home page, before
// any consent. /book-a-demo is written in French only, so the other editions keep the button alone.
export async function BookDemo() {
  const tr = await getTr()
  if (!CALENDLY_URL) return null
  const points = [
    tr('Une démonstration sur vos propres photos, en direct'),
    tr('Un tarif sur mesure au-delà du forfait Business'),
    tr('Une prise en main pour vos équipes, sur un ou plusieurs sites'),
  ]
  return (
    <section id="reserver" aria-labelledby="reserver-title" className="section-y on-ink bg-as-ink text-as-cream">
      <div className="page-container grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-7">
          <h2 id="reserver-title" className={cn(H2, 'max-w-[12em] text-as-cream md:text-[72px]')}>{fr(tr('Voyez VirtuAuto sur vos propres voitures.'))}</h2>
          <p className="mt-6 max-w-[34em] text-base text-as-cream/80 md:text-xl">
            {fr(tr('Réservez un échange de 30 minutes : vous choisissez le jour et l’heure, nous traitons quelques-unes de vos photos avec vous.'))}
          </p>
        </div>
        <div className="lg:col-span-5">
          <ul className="flex flex-col gap-3 text-base md:text-lg">
            {points.map(p => <li key={p} className="flex gap-3"><span className="font-bold text-as-sand" aria-hidden>✓</span>{p}</li>)}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <TrackedLink href={CALENDLY_URL} newTab ctaId="home_book_slot" label="Choisir un créneau" location="home_book_demo" className="btn btn-primary btn-lg">
              {tr('Choisir un créneau')}<span className="sr-only"> {tr('(nouvel onglet)')}</span>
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
