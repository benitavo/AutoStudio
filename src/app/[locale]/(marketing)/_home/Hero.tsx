import { cn } from '@/lib/utils'
import { comparePicture, type CarId, type DecorSlug } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { TrackedLink } from '../_components/TrackedLink'
import { getTr } from '@/i18n/tr.server'

// The dark room that opens the home: one line that sells, one sentence that names the whole tool
// (photos, logo, video) and one button, all centred; under them, three still pictures from edge to
// edge. The middle one is the same car, half on the lot and half in the showroom; the two at its
// sides face it, so the row is balanced around the centre. No video and nothing to press here
// (asked for on 30/12/2026): the videos come further down.

/** withVideo, withVoice: whether the presentation video and its voice are on sale. */
export async function Hero({ withVideo, withVoice }: { withVideo: boolean; withVoice: boolean }) {
  const tr = await getTr()
  return (
    <section aria-labelledby="hero-title" className="on-ink bg-as-night text-as-cream">
      <div className="page-container pb-8 pt-9 text-center lg:pb-10 lg:pt-12">
        <h1 id="hero-title" className="mx-auto max-w-[13em] font-display text-[50px] font-extrabold leading-[0.93] text-balance sm:text-[72px] lg:text-[92px]">
          {fr(tr('Vos voitures méritent mieux qu’un parking.'))}
        </h1>
        <p className="mx-auto mt-5 max-w-[46rem] text-lg leading-snug text-balance text-as-cream/85 md:text-xl">
          {!withVideo
            ? tr('Photos de showroom et logo de votre garage : toute l’annonce, depuis votre téléphone.')
            : withVoice
              ? tr('Photos de showroom, logo de votre garage, vidéo avec voix : toute l’annonce, depuis votre téléphone.')
              : tr('Photos de showroom, logo de votre garage, vidéo en musique : toute l’annonce, depuis votre téléphone.')}
        </p>
        <TrackedLink href="/signup" ctaId="hero_signup" label="Essayer gratuitement" location="hero" className="btn btn-primary btn-lg mt-6 px-8 text-lg">
          {tr('Essayer gratuitement')}
        </TrackedLink>
      </div>

      <div className="grid grid-cols-2 gap-1 lg:grid-cols-[1fr_1.5fr_1fr]">
        <div className="relative col-span-2 aspect-[4/3] overflow-hidden lg:order-2 lg:col-span-1 lg:aspect-[7/5]">
          <Still car="sportive" name="showroom-lumiere" sizes={MIDDLE} eager alt={tr('La même compacte rouge : à gauche la photo prise sur un parc, à droite le rendu VirtuAuto dans un showroom')} />
          <div className="absolute inset-0 [clip-path:inset(0_50%_0_0)]">
            <Still car="sportive" name="before" sizes={MIDDLE} eager alt="" />
          </div>
          <span aria-hidden className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-as-cream" />
          <span aria-hidden className={cn(LABEL, 'left-3 bg-as-night/85 text-as-cream')}>{tr("Photo d'origine")}</span>
          <span aria-hidden className={cn(LABEL, 'right-3 bg-as-action text-as-ink')}>{tr('Rendu VirtuAuto')}</span>
        </div>
        {/* Cropped on their fronts, which look at the middle picture. */}
        <div className="relative aspect-square overflow-hidden lg:order-1 lg:aspect-auto">
          <Still car="berline" name="showroom-nuit" sizes={SIDE} alt={tr('Rendu VirtuAuto : la même berline dans un showroom du soir, sol brillant, mur de lattes de bois et baies vitrées')} className="object-[92%_50%]" />
        </div>
        <div className="relative aspect-square overflow-hidden lg:order-3 lg:aspect-auto">
          <Still car="suv" name="studio-noir" sizes={SIDE} alt={tr('Rendu VirtuAuto : un SUV noir en studio noir')} className="object-[8%_50%]" />
        </div>
      </div>
    </section>
  )
}

const MIDDLE = '(min-width: 1024px) 43vw, 100vw'
// Wider than the box: the 4:3 picture is cropped to it by its height.
const SIDE = '(min-width: 1024px) 42vw, 67vw'
const LABEL = 'absolute top-3 rounded-img px-2.5 py-1 text-xs font-semibold'

function Still({ car, name, sizes, alt, eager = false, className }: { car: CarId; name: 'before' | DecorSlug; sizes: string; alt: string; eager?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...comparePicture(car, name)} sizes={sizes} alt={alt} width={2000} height={1500} decoding="async" fetchPriority={eager ? 'high' : 'auto'}
      className={cn('absolute inset-0 h-full w-full object-cover', className)} />
  )
}
