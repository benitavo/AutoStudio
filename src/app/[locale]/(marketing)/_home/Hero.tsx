import { PresentationPlayer } from '@/components/site/PresentationPlayer'
import { fr } from '@/lib/typo'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'
import { HeroFilm } from './HeroFilm'

// The dark room that opens the home: one line that sells, one sentence that names the whole tool
// (photos, logo, video with its voice) and one button. The rest is shown, not told (30/12/2026): the
// film of three cars whose rooms change, its edges fading into the dark, and on top of it a real
// video the product made, in the visitor's language. The photo drop zone moved to the last call.
const FADE = '[mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent,rgba(0,0,0,.45)_9%,#000_22%),linear-gradient(transparent,#000_12%,#000_84%,transparent)]'

/** withVideo, withVoice: whether the presentation video and its voice are on sale. */
export async function Hero({ withVideo, withVoice }: { withVideo: boolean; withVoice: boolean }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink relative isolate overflow-hidden bg-as-night text-as-cream">
      <div className="page-container grid grid-cols-1 gap-y-6 pb-10 pt-8 lg:min-h-[min(calc(100svh-var(--header-h)),46rem)] lg:content-center lg:py-12">
        <div className="relative z-10 lg:max-w-[34rem]">
          <h1 id="hero-title" className="font-display text-[52px] font-extrabold leading-[0.93] text-balance sm:text-[72px] xl:text-[96px]">
            {fr(tr('Vos voitures méritent mieux qu’un parking.'))}
          </h1>
          <p className="mt-5 max-w-[26rem] text-lg leading-snug text-as-cream/85 md:text-xl">
            {!withVideo
              ? tr('Photos de showroom et logo de votre garage : toute l’annonce, depuis votre téléphone.')
              : withVoice
                ? tr('Photos de showroom, logo de votre garage, vidéo avec voix : toute l’annonce, depuis votre téléphone.')
                : tr('Photos de showroom, logo de votre garage, vidéo en musique : toute l’annonce, depuis votre téléphone.')}
          </p>
          <TrackedLink href="/signup" ctaId="hero_signup" label="Essayer gratuitement" location="hero" className="btn btn-primary btn-lg mt-7 px-8 text-lg">
            {tr('Essayer gratuitement')}
          </TrackedLink>
        </div>
        <div className="relative -mx-[clamp(20px,4vw,48px)] lg:absolute lg:right-0 lg:top-1/2 lg:mx-0 lg:w-[min(62vw,60rem)] lg:-translate-y-1/2">
          <HeroFilm
            label={tr('Trois voitures photographiées sur un parc : leur décor devient un studio, puis un showroom, sans que la voiture change')}
            pictureClassName={FADE}
          />
          {/* Cropped to its picture and its sentence: whole, the vertical video hid the car with its empty foot. */}
          {withVideo && (
            <div className="absolute bottom-0 right-5 w-[34%] max-w-[16rem] lg:bottom-[5%] lg:right-[4%] lg:w-[27%]">
              <PresentationPlayer
                src={`/exemples/muscle-jaune-vertical-${tr.locale}.mp4`}
                poster={`/exemples/muscle-jaune-vertical-${tr.locale}.webp`}
                label={tr('Vidéo d’exemple : une muscle car jaune en studio noir')}
                soundLabel={tr('Écouter')}
                compact
                className="shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] [&_video]:aspect-square [&_video]:object-[50%_37%] [&_video]:ring-as-cream/40"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
