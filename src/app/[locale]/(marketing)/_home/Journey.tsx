import type { ReactNode } from 'react'
import Image from 'next/image'
import { Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { H2_HOME, H3, NOTE } from '@/components/croquis/styles'
import { OUTLINES } from '@/components/app/guided-shoot-outlines'
import { GuidedScreen } from '@/components/site/GuidedAngles'
import { PresentationPlayer } from '@/components/site/PresentationPlayer'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { TrackedLink } from '../_components/TrackedLink'

// The whole journey, from the car park to the video (30/12/2026): the video playing on a phone that
// stands in the evening showroom, then its four steps, a line each: what the dealer will live, not everything the app does, along one road that crosses the page from edge
// to edge. On a phone the road is swiped sideways, one step after the other, so the page stays short.
//
// The recap's texts, app and voice are in the picture and the sound, so there is one per language of
// the site: public/features/video/recap-<locale>.mp4 and .webp. A new language needs both files.

interface Step { title: string; body: string; picture: ReactNode }

/** withVideo, withVoice: whether the presentation video and its voice are on sale. */
export async function Journey({ withVideo, withVoice }: { withVideo: boolean; withVoice: boolean }) {
  const tr = await getTr()
  const recap = withVideo ? `/features/video/recap-${tr.locale}` : null
  const steps: Step[] = [
    {
      title: tr('Photographiez'),
      body: tr('Votre téléphone vous guide, angle par angle.'),
      picture: (
        <Picture src="/features/photo-guidee.webp" width={1100} alt={tr('Écran des photos guidées : le gabarit d’une voiture vue de trois quarts avant, posé sur une citadine grise')}>
          <svg viewBox="0 0 400 300" aria-hidden className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round">
            <path d={OUTLINES.front34.body} />
          </svg>
        </Picture>
      ),
    },
    {
      title: tr('Entrez en showroom'),
      body: tr('Le parking disparaît, votre voiture reste la même.'),
      picture: (
        <Picture
          src="/features/generation.webp"
          width={1600}
          alt={tr('Un coupé gris : à gauche la photo prise sur un parc, à droite le rendu VirtuAuto dans le showroom du soir')}
        />
      ),
    },
    {
      title: tr('Signez vos annonces'),
      body: tr('Votre logo sur vos images : on reconnaît votre garage.'),
      picture: (
        // Close on the corner: at this size the logo would not be seen on the whole render.
        <Picture
          src="/features/votre-fond-logo.webp"
          width={1600}
          zoom={2}
          alt={tr('Rendu : le coupé garé dans le showroom importé, avec le logo « Votre garage » en bas à droite')}
          className="origin-bottom-right scale-[2]"
        />
      ),
    },
    withVideo ? {
      title: tr('Publiez sur vos réseaux'),
      body: withVoice
        ? tr('La vidéo, racontée par une voix, prête pour Instagram, TikTok et Facebook.')
        : tr('La vidéo, montée en musique, prête pour Instagram, TikTok et Facebook.'),
      picture: (
        <Picture
          src="/features/etape-video.webp"
          alt={tr('Vidéo d’exemple : une muscle car jaune en studio noir')}
        >
          <span aria-hidden className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full bg-as-cream text-as-ink">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </span>
        </Picture>
      ),
    } : {
      title: tr('Publiez l’annonce'),
      body: tr('Vos images sont prêtes pour vos sites et vos réseaux.'),
      picture: <Picture src="/compare/suv/studio-noir-sm.webp" alt={tr('Rendu VirtuAuto : un SUV noir en studio noir')} />,
    },
  ]
  return (
    <section id="parcours" aria-labelledby="parcours-title" className="on-ink bg-as-night text-as-cream">
      <div className="relative isolate overflow-hidden">
        <Image src="/background/showroom-nuit.jpg" alt="" fill sizes="100vw" quality={70} className="-z-20 object-cover object-[50%_62%]" />
        {/* Darker under the text, and closing on the room's own black above and below. */}
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(#0B0C0F,transparent_22%,transparent_70%,#0B0C0F),linear-gradient(90deg,rgba(11,12,15,.88),rgba(11,12,15,.62)_50%,rgba(11,12,15,.15))]" />
        <div className="page-container grid grid-cols-1 items-center gap-x-14 gap-y-10 py-14 md:py-16 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 id="parcours-title" className={H2_HOME}>
              {withVideo ? tr('Du parking à vos réseaux, en quelques minutes.') : tr('Du parking à vos annonces, en quelques minutes.')}
            </h2>
            <p className="mt-6 max-w-[32em] text-base text-as-cream/85 md:text-xl">
              {recap
                ? fr(tr('Un téléphone suffit. Regardez l’application en action, puis suivez le chemin jusqu’à l’annonce.'))
                : fr(tr('Un téléphone suffit. Suivez le chemin jusqu’à l’annonce.'))}
            </p>
            <TrackedLink href="/signup" ctaId="journey_signup" label="Essayer avec vos photos" location="journey" className="btn btn-primary btn-lg mt-8">
              {tr('Essayer avec vos photos')}
            </TrackedLink>
          </div>
          <div className="lg:col-span-5">
            {recap ? (
              <figure className="mx-auto w-full max-w-[17rem] lg:max-w-[19rem]">
                <PresentationPlayer
                  src={`${recap}.mp4`}
                  poster={`${recap}.webp`}
                  label={tr('Vidéo récapitulative : les photos guidées, le décor, la retouche, le logo et la vidéo avec voix, dans l’application')}
                  soundLabel={tr('Écouter avec le son')}
                  className={PHONE}
                />
                <figcaption className={cn(NOTE, 'mt-4 text-center text-[15px] text-as-cream/80')}>{fr(tr('Voitures et garage d’exemple.'))}</figcaption>
              </figure>
            ) : <GuidedScreen />}
          </div>
        </div>
      </div>

      <ol
        // Focusable, so the keyboard can scroll it sideways under 1024 px.
        tabIndex={0}
        aria-labelledby="parcours-title"
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-[clamp(20px,4vw,48px)] pb-14 pt-2 [scrollbar-width:none] md:pb-16 lg:gap-6 lg:overflow-visible"
      >
        {steps.map((s, i) => (
          <li key={s.title} className="relative w-[74vw] max-w-[20rem] shrink-0 snap-center lg:w-auto lg:max-w-none lg:flex-1 lg:shrink">
            {/* The road: one line from the left edge of the screen to the right one, a stop per step. */}
            <span aria-hidden className={cn('absolute top-[1.375rem] h-0.5 bg-as-action', i === 0 ? '-left-[clamp(20px,4vw,48px)]' : '-left-6', i === steps.length - 1 ? '-right-[clamp(20px,4vw,48px)]' : 'right-0')} />
            <p className="relative inline-flex h-11 items-center rounded-full bg-as-action px-4 text-[15px] font-bold text-as-ink">{tr('Étape {0}', [i + 1])}</p>
            <div className="mt-5">{s.picture}</div>
            <h3 className={cn(H3, 'mt-5 text-as-cream md:text-[36px]')}>{s.title}</h3>
            <p className="mt-2 max-w-[22em] text-lg leading-snug text-as-cream/75">{fr(s.body)}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The video's box as a phone: a thick dark case and a thin light edge, nothing more. */
const PHONE = 'rounded-[2.25rem] bg-as-night p-2.5 ring-1 ring-as-cream/30 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.9)] [&_video]:rounded-[1.75rem] [&_video]:ring-0'

/** width: the file's own, when it also exists 800 px wide (<name>-800.webp). zoom: how much its class enlarges it.
 *  A phone's 20rem card is announced at 15rem, so that at 3 pixels per point it takes the small file (see Hero). */
function Picture({ src, width, zoom = 1, alt, className, children }: { src: string; width?: number; zoom?: number; alt: string; className?: string; children?: ReactNode }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-as-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} srcSet={width ? `${src.replace('.webp', '-800.webp')} 800w, ${src} ${width}w` : undefined} sizes={width ? `(min-width: 1024px) ${25 * zoom}vw, ${15 * zoom}rem` : undefined} alt={alt} width={800} height={600} loading="lazy" decoding="async" className={cn('block h-full w-full object-cover', className)} />
      {children}
    </div>
  )
}
