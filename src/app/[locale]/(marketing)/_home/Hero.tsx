import { BeforeAfter } from '@/components/site/BeforeAfter'
import { comparePicture } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { RatingLine } from '@/components/site/Testimonials'
import type { ReviewSummary } from '@/lib/reviews'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The dark room that opens the home: on the left one line that sells (since 31/12/2026 the home's
// argument: cars seen more sell more, and putting each one on the social networks takes minutes), one sentence that names the
// whole tool (photos, logo, video) and one button; on the right one car, its photo and its render
// under a handle, all four edges fading into the room (30/12/2026: a row of three pictures was
// judged ugly). The section is wider than the rest of the page (asked for on 30/12/2026) and its
// title grows with the screen; the picture's height is capped so that it fits a low screen. It stops
// short of the edge: the whole car is seen and never looks pushed against it. No video here: the videos come further down.
// The picture fills a phone's width, but is announced at three quarters of it: at 3 pixels per point
// the phone then takes the 1000 px file, not the 2000 px one (four times the area, no visible gain).
const SIZES = '(min-width: 1024px) 64vw, 75vw'
const FADE = '[mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,rgba(0,0,0,.55)_9%,#000_20%,#000_82%,transparent_99%),linear-gradient(transparent,rgba(0,0,0,.5)_9%,#000_22%,#000_74%,transparent_98%)]'

/**
 * withVideo, withVoice: whether the presentation video and its voice are on sale.
 * freeRenders: the photos offered once, at sign-up (PricingConfig.freeCredits).
 * summary: the rating computed from the published reviews, null while there are too few.
 */
export async function Hero({ withVideo, withVoice, freeRenders, summary }: { withVideo: boolean; withVoice: boolean; freeRenders: number; summary: ReviewSummary | null }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink relative isolate overflow-hidden bg-as-night text-as-cream">
      <div className="page-container grid grid-cols-1 items-center gap-y-4 pb-8 pt-8 lg:max-w-[120rem] lg:grid-cols-12 lg:py-8">
        {/* Above the picture, which runs a little under the text on a wide screen. */}
        <div className="relative z-10 lg:pointer-events-none lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:[&_a]:pointer-events-auto">
          <h1 id="hero-title" className="max-w-[9em] lg:max-w-[6.7em] font-display text-[48px] font-extrabold leading-[0.95] text-balance sm:text-[68px] lg:text-[clamp(54px,5.4vw,104px)]">
            {fr(tr('Plus vos voitures sont vues, plus elles se vendent.'))}
          </h1>
          <p className="mt-5 max-w-[29rem] lg:max-w-[20rem] xl:max-w-[28rem] 2xl:max-w-[32rem] text-lg leading-snug text-pretty text-as-cream/85 md:text-xl 2xl:text-2xl 2xl:leading-snug">
            {!withVideo
              ? tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom et ajoute votre logo. Vos annonces et vos réseaux sont servis en quelques minutes par voiture.')
              : withVoice
                ? tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom, ajoute votre logo et crée la vidéo avec voix pour vos réseaux. Quelques minutes par voiture, et tout votre parc se montre.')
                : tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom, ajoute votre logo et crée la vidéo en musique pour vos réseaux. Quelques minutes par voiture, et tout votre parc se montre.')}
          </p>
          <TrackedLink href="/signup" ctaId="hero_signup" label="Essayer gratuitement" location="hero" className="btn btn-primary btn-lg mt-7 px-8 text-lg">
            {tr('Essayer gratuitement')}
          </TrackedLink>
          <p className="mt-3 text-base text-as-cream/85">{tr('{0} photos offertes, sans carte bancaire.', [freeRenders])}</p>
          {summary && (
            <p className="mt-1">
              <TrackedLink href="/reviews" ctaId="hero_reviews" label="Note des clients" location="hero" className="inline-flex min-h-11 items-center rounded-img text-base text-as-cream/90 underline-offset-4 hover:underline">
                <RatingLine summary={summary} dark />
              </TrackedLink>
            </p>
          )}
        </div>
        <div className="-mx-[clamp(20px,4vw,48px)] lg:col-span-8 lg:col-start-5 lg:row-start-1 lg:mx-0 lg:ml-auto lg:w-full lg:max-w-[calc((100svh-var(--header-h)-4rem)*1.5)] lg:translate-x-[2vw]">
          <BeforeAfter
            before={{ ...comparePicture('sportive', 'before'), alt: tr("Photo d'origine : une compacte rouge sur un parc d'occasion, sol mouillé et ciel gris") }}
            after={{ ...comparePicture('sportive', 'studio-noir'), alt: tr('Rendu VirtuAuto : la même compacte rouge dans un studio noir, sous un plafond de lumière') }}
            sizes={SIZES}
            rest={0.5}
            priority
            sweep
            rounded="rounded-none"
            className="bg-transparent lg:aspect-[3/2]"
            pictureClassName={FADE}
            beforeLabelClassName="lg:left-[22%]"
          />
        </div>
      </div>
    </section>
  )
}
