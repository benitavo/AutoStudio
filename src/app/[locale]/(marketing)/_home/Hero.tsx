import { BeforeAfter } from '@/components/site/BeforeAfter'
import { HeroPhotoDrop } from '@/components/croquis/HeroPhotoDrop'
import { NOTE } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { comparePicture } from '@/lib/showcase'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The ink band that opens the home, on Florelis' model: the promise first and largest, a real
// render to drag against its photo, and the photo of a car dropped right here as the way in. On a
// phone the order is title, comparator, drop zone, then the lead, so the drop zone stays on the
// first screen. From lg up the text column sits left and the comparator right, centred on it.
const SIZES = '(min-width: 1280px) 600px, (min-width: 1024px) 48vw, calc(100vw - 40px)'

export async function Hero({ freeRenders, withVideo }: { freeRenders: number; withVideo: boolean }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink bg-as-ink pb-12 pt-8 text-as-cream md:pb-16 md:pt-12">
      <div className="page-container">
        <div className="grid grid-cols-1 gap-x-12 gap-y-4 lg:grid-cols-12 lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-y-6">
          <h1 id="hero-title" className="font-display text-[40px] font-extrabold leading-[1] text-balance sm:text-[52px] lg:col-span-6 lg:col-start-1 lg:row-start-2 xl:text-[64px]">
            {tr('Vos photos de parc, en photos de showroom.')}
            <span className="mt-3 block font-sans text-sm font-semibold leading-snug text-as-sand sm:text-base">
              {tr('Logiciel de photos de véhicules pour garages et concessions')}
            </span>
          </h1>
          <figure className="lg:col-span-6 lg:col-start-7 lg:row-span-5 lg:row-start-1 lg:self-center">
            <BeforeAfter
              before={{ ...comparePicture('sportive', 'before'), alt: tr("Photo d'origine : une compacte rouge sur un parc d'occasion, sol mouillé et ciel gris") }}
              after={{ ...comparePicture('sportive', 'showroom-lumiere'), alt: tr('Rendu VirtuAuto : la même compacte garée le long de la vitrine d’un showroom baigné de lumière') }}
              sizes={SIZES}
              priority
              sweep
            />
            <figcaption className={`${NOTE} mt-2 text-as-cream/85 sm:text-[19px]`}>
              {fr(tr('La photo prise sur le parc, puis son vrai rendu : faites glisser.'))}
            </figcaption>
          </figure>
          <div className="lg:col-span-6 lg:col-start-1 lg:row-start-4">
            <HeroPhotoDrop />
            {/* The proof right under the way in: only what is true today. */}
            <p className="mt-3 text-sm text-as-sand text-pretty">
              {tr('{0} rendus offerts chaque mois · sans carte bancaire · crédit rendu si le rendu échoue', [freeRenders])}
            </p>
            <TrackedLink
              href="/signup"
              ctaId="hero_signup"
              label="Ou commencer sans photo"
              location="hero"
              className="mt-1 inline-flex min-h-11 items-center rounded-img text-sm text-as-cream/80 underline decoration-as-cream/30 underline-offset-4 hover:text-as-cream hover:decoration-as-cream"
            >
              {tr('Ou commencer sans photo')}
            </TrackedLink>
            {withVideo && (
              <p className="mt-1 text-sm text-as-cream/80">
                {tr('Nouveau :')}{' '}
                <a href="#video" className="inline-flex min-h-11 items-center rounded-img font-semibold text-as-sand underline underline-offset-4 hover:text-as-cream">{tr('la vidéo de votre voiture, avec voix off')}</a>
              </p>
            )}
          </div>
          <p className="text-base leading-relaxed text-as-cream/80 md:text-xl lg:col-span-6 lg:col-start-1 lg:row-start-3">
            {tr('Photographiez la voiture là où elle est garée. VirtuAuto remplace le parking, le grillage et le ciel gris par un décor de concession, sans toucher à la voiture, en moins d\'une minute.')}
          </p>
        </div>
      </div>
    </section>
  )
}
