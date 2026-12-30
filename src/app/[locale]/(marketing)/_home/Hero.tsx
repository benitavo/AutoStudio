import { Play } from 'lucide-react'
import { BeforeAfter } from '@/components/site/BeforeAfter'
import { HeroPhotoDrop } from '@/components/croquis/HeroPhotoDrop'
import { NOTE, TEXT_LINK_DARK } from '@/components/croquis/styles'
import { cn } from '@/lib/utils'
import { fr } from '@/lib/typo'
import { comparePicture } from '@/lib/showcase'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The dark room that opens the home (30/12/2026): the promise set very large on the left, and the car
// coming out of the dark on the right, wider than its column and out to the edge of the screen. The
// edges of both pictures fade into the room, so the black studio has no frame around it. The handle
// rests left of the middle: the render leads, the car park stays visible. On a phone the order is
// title, comparator, drop zone, then the lead, so the drop zone stays on the first screen.
const SIZES = '(min-width: 1024px) 60vw, 100vw'
const FADE = '[mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,rgba(0,0,0,.45)_9%,#000_20%),linear-gradient(transparent,#000_12%,#000_84%,transparent)]'

// withVideo: the presentation video is on sale, so the lead points to the journey that ends with it (#parcours), the
// second thing the same photos give.
export async function Hero({ freeRenders, withVideo = false }: { freeRenders: number; withVideo?: boolean }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink relative isolate overflow-hidden bg-as-night text-as-cream">
      <div className="page-container grid grid-cols-1 gap-y-4 pb-10 pt-7 lg:min-h-[min(calc(100svh-var(--header-h)),54rem)] lg:grid-cols-12 lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-y-6 lg:py-12">
        <h1 id="hero-title" className="font-display text-[44px] font-extrabold leading-[0.95] text-balance sm:text-[64px] lg:col-span-6 lg:col-start-1 lg:row-start-2 lg:text-[64px] xl:text-[80px]">
          {tr('Vos photos de parc, en photos de showroom.')}
          <span className="mt-4 block font-sans text-sm font-semibold leading-snug text-as-sand sm:text-base lg:max-w-[23rem] xl:max-w-none">
            {tr('Logiciel de photos de véhicules pour garages et concessions')}
          </span>
        </h1>
        <figure className="-mx-[clamp(20px,4vw,48px)] lg:absolute lg:right-0 lg:top-1/2 lg:-z-10 lg:mx-0 lg:w-[min(60vw,72rem)] lg:-translate-y-1/2">
          <BeforeAfter
            before={{ ...comparePicture('sportive', 'before'), alt: tr("Photo d'origine : une compacte rouge sur un parc d'occasion, sol mouillé et ciel gris") }}
            after={{ ...comparePicture('sportive', 'studio-noir'), alt: tr('Rendu VirtuAuto : la même compacte rouge dans un studio noir, sous un plafond de lumière') }}
            sizes={SIZES}
            rest={0.4}
            priority
            sweep
            rounded="rounded-none"
            className="bg-transparent"
            pictureClassName={FADE}
            beforeLabelClassName="lg:left-[20%]"
          />
          <figcaption className={cn(NOTE, 'px-5 text-center text-[15px] text-as-cream/70 lg:absolute lg:inset-x-0 lg:top-full')}>
            {fr(tr('La photo prise sur le parc, puis son vrai rendu : faites glisser.'))}
          </figcaption>
        </figure>
        <div className="lg:col-span-5 lg:col-start-1 lg:row-start-4 lg:max-w-[28rem]">
          <HeroPhotoDrop />
          {/* The proof right under the way in: only what is true today. */}
          <p className="mt-3 text-sm text-as-cream/70 text-pretty">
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
        </div>
        <div className="lg:col-span-5 lg:col-start-1 lg:row-start-3 lg:max-w-[27rem]">
          <p className="text-base leading-relaxed text-as-cream/80 md:text-lg">
            {tr('Photographiez la voiture là où elle est garée. VirtuAuto remplace le parking, le grillage et le ciel gris par un décor de concession, sans toucher à la voiture, en moins d\'une minute.')}
          </p>
          {withVideo && (
            <a href="#parcours" className={`${TEXT_LINK_DARK} mt-2 inline-flex min-h-11 items-center gap-2 rounded-img text-base`}>
              <Play className="h-4 w-4 fill-current" aria-hidden />
              {fr(tr('Et avec les mêmes photos, une vidéo d’annonce : voir l’exemple'))}
            </a>
          )}
        </div>
      </div>
    </section>
  )
}
