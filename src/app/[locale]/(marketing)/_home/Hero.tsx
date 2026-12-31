import { BeforeAfter } from '@/components/site/BeforeAfter'
import { comparePicture } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { RatingLine } from '@/components/site/Testimonials'
import type { ReviewSummary } from '@/lib/reviews'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The dark room that opens the home: on the left the promise in a small line (cars seen more sell
// more), then the hook as the title: the minutes it takes to put each car on the social networks
// (31/12/2026, asked for: the hook read last, at the end of the sentence, and the title only said a
// general truth). Then one sentence that names the whole tool and the networks, and one button that
// says what the visitor will do, the line under it saying that it is free; on the right one car, its photo and its render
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
 * summary: the rating computed from the published reviews, null while there are too few.
 */
export async function Hero({ withVideo, withVoice, summary }: { withVideo: boolean; withVoice: boolean; summary: ReviewSummary | null }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink relative isolate overflow-hidden bg-as-night text-as-cream">
      <div className="page-container grid grid-cols-1 items-center gap-y-4 pb-8 pt-8 lg:max-w-[120rem] lg:grid-cols-12 lg:py-8">
        {/* Above the picture, which runs a little under the text on a wide screen. */}
        <div className="relative z-10 lg:pointer-events-none lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:[&_a]:pointer-events-auto">
          <p className="mb-4 max-w-[26rem] text-lg font-semibold leading-snug text-balance text-as-sand md:text-xl">
            {fr(tr('Plus vos voitures sont vues, plus elles se vendent.'))}
          </p>
          <h1 id="hero-title" className="max-w-[9em] lg:max-w-[6.7em] font-display text-[48px] font-extrabold leading-[0.95] text-balance sm:text-[68px] lg:text-[clamp(54px,5.4vw,104px)]">
            {fr(tr('Chaque voiture sur vos réseaux, en quelques minutes.'))}
          </h1>
          <p className="mt-5 max-w-[29rem] lg:max-w-[20rem] xl:max-w-[28rem] 2xl:max-w-[32rem] text-lg leading-snug text-pretty text-as-cream/85 md:text-xl 2xl:text-2xl 2xl:leading-snug">
            {fr(!withVideo
              ? tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom et ajoute votre logo. Ses photos sont prêtes pour Instagram, TikTok et Facebook.')
              : withVoice
                ? tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom, ajoute votre logo et crée sa vidéo avec voix pour Instagram, TikTok et Facebook.')
                : tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom, ajoute votre logo et crée sa vidéo en musique pour Instagram, TikTok et Facebook.'))}
          </p>
          {/* Same ctaId as before 31/12/2026, so the click series goes on across the change of words. */}
          <TrackedLink href="/signup" ctaId="hero_signup" label="Préparer ma première voiture" location="hero" className="btn btn-primary btn-lg mt-7 px-8 text-lg">
            {tr('Préparer ma première voiture')}
          </TrackedLink>
          <p className="mt-3 text-base text-as-cream/85">{tr('Essai gratuit, sans carte bancaire.')}</p>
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
