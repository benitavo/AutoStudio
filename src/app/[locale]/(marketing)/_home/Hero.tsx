import { BeforeAfter } from '@/components/site/BeforeAfter'
import { comparePicture } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The dark room that opens the home: on the left one line that sells, one sentence that names the
// whole tool (photos, logo, video) and one button; on the right one car, its photo and its render
// under a handle, all four edges fading into the room (30/12/2026: a row of three pictures was
// judged ugly). The picture stops short of the screen's edge, so the whole car is seen and never
// looks pushed against the edge of the screen. No video here: the videos come further down.
const SIZES = '(min-width: 1024px) 58vw, 100vw'
const FADE = '[mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,rgba(0,0,0,.55)_9%,#000_20%,#000_82%,transparent_99%),linear-gradient(transparent,rgba(0,0,0,.5)_9%,#000_22%,#000_74%,transparent_98%)]'

/** withVideo, withVoice: whether the presentation video and its voice are on sale. */
export async function Hero({ withVideo, withVoice }: { withVideo: boolean; withVoice: boolean }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink relative isolate overflow-hidden bg-as-night text-as-cream">
      <div className="page-container grid grid-cols-1 items-center gap-y-4 pb-8 pt-8 lg:min-h-[min(calc(100svh-var(--header-h)),46rem)] lg:grid-cols-12 lg:py-10">
        {/* Above the picture, which runs a little under the text on a wide screen. */}
        <div className="relative z-10 lg:pointer-events-none lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:[&_a]:pointer-events-auto">
          <h1 id="hero-title" className="max-w-[9em] lg:max-w-[6.7em] font-display text-[48px] font-extrabold leading-[0.95] text-balance sm:text-[68px] lg:text-[56px] xl:text-[76px]">
            {fr(tr('Donnez envie d’acheter dès la première photo.'))}
          </h1>
          <p className="mt-5 max-w-[29rem] lg:max-w-[20rem] xl:max-w-[28rem] text-lg leading-snug text-pretty text-as-cream/85 md:text-xl">
            {!withVideo
              ? tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom et ajoute votre logo. Votre annonce est prête en quelques minutes.')
              : withVoice
                ? tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom, ajoute votre logo et crée la vidéo avec voix. Votre annonce est prête en quelques minutes.')
                : tr('Photographiez la voiture sur le parking : VirtuAuto la met en showroom, ajoute votre logo et crée la vidéo en musique. Votre annonce est prête en quelques minutes.')}
          </p>
          <TrackedLink href="/signup" ctaId="hero_signup" label="Essayer gratuitement" location="hero" className="btn btn-primary btn-lg mt-7 px-8 text-lg">
            {tr('Essayer gratuitement')}
          </TrackedLink>
        </div>
        <div className="-mx-[clamp(20px,4vw,48px)] lg:col-span-8 lg:col-start-5 lg:row-start-1 lg:mx-0 lg:translate-x-[min(4.5vw,5.5rem)]">
          <BeforeAfter
            before={{ ...comparePicture('sportive', 'before'), alt: tr("Photo d'origine : une compacte rouge sur un parc d'occasion, sol mouillé et ciel gris") }}
            after={{ ...comparePicture('sportive', 'studio-noir'), alt: tr('Rendu VirtuAuto : la même compacte rouge dans un studio noir, sous un plafond de lumière') }}
            sizes={SIZES}
            rest={0.5}
            priority
            sweep
            rounded="rounded-none"
            className="bg-transparent"
            pictureClassName={FADE}
            beforeLabelClassName="lg:left-[22%]"
          />
        </div>
      </div>
    </section>
  )
}
