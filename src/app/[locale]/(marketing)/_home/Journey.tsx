import type { ReactNode } from 'react'
import Image from 'next/image'
import { Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { H2_HOME, H3, NOTE, TEXT_LINK_DARK } from '@/components/croquis/styles'
import { OUTLINES } from '@/components/app/guided-shoot-outlines'
import { GuidedScreen } from '@/components/site/GuidedAngles'
import { PresentationDemo } from '@/components/site/PresentationDemo'
import { PresentationPlayer } from '@/components/site/PresentationPlayer'
import { Link } from '@/i18n/routing'
import { isTranslatedPath } from '@/i18n/routing-config'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { TrackedLink } from '../_components/TrackedLink'

// The whole journey, from the car park to the video (30/12/2026): the video playing on a phone that
// stands in the evening showroom, then the five steps along one road that crosses the page from edge
// to edge. On a phone the road is swiped sideways, one step after the other, so the page stays short.
//
// The recap's texts and app are in the picture, so an edition shows it only once a video exists in
// its language (public/features/video/recap-<locale>.mp4 and .webp): the others show the example
// presentation video, which has one file per language. To add a recap, drop its two files and list
// it here.
const RECAP_LOCALES: readonly string[] = ['fr']

interface Step { title: string; body: string; picture: ReactNode; link?: ReactNode }

/** withVideo, withVoice: whether the presentation video and its voice are on sale. */
export async function Journey({ withVideo, withVoice }: { withVideo: boolean; withVoice: boolean }) {
  const tr = await getTr()
  const recap = withVideo && RECAP_LOCALES.includes(tr.locale) ? `/features/video/recap-${tr.locale}` : null
  const steps: Step[] = [
    {
      title: tr('14 photos guidées'),
      body: tr('7 autour de la voiture, 7 dans l’habitacle. Un gabarit montre où vous placer, et le téléphone prévient s’il est trop haut ou trop bas.'),
      picture: (
        <Picture src="/features/photo-guidee.webp" alt={tr('Écran des photos guidées : le gabarit d’une voiture vue de trois quarts avant, posé sur une citadine grise')}>
          <svg viewBox="0 0 400 300" aria-hidden className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round">
            <path d={OUTLINES.front34.body} />
          </svg>
        </Picture>
      ),
      link: (tr.locale === 'fr' || isTranslatedPath('/features', tr.locale)) && (
        <Link href="/features#photos-guidees" className={cn(TEXT_LINK_DARK, 'inline-flex min-h-11 items-center rounded-img text-[15px]')}>
          {tr('Voir les 14 angles un par un')}
        </Link>
      ),
    },
    {
      title: tr('Un décor de concession'),
      body: tr('Choisissez un décor prêt, ou une photo de votre propre showroom. Seul le fond change, pas la voiture. Jusqu’à vingt photos d’un coup.'),
      picture: (
        <Picture
          src="/features/generation.webp"
          alt={tr('Un coupé gris : à gauche la photo prise sur un parc, à droite le rendu VirtuAuto dans le showroom du soir')}
        />
      ),
    },
    {
      title: tr('La retouche en une phrase'),
      body: tr('Écrivez ce que vous voulez, par exemple une lumière plus chaude.'),
      picture: (
        <Picture
          src="/features/retouche.webp"
          alt={tr('Une citadine grise en showroom : à gauche le rendu, à droite le même après une retouche de la lumière, plus chaude')}
        />
      ),
    },
    {
      title: tr('Votre logo'),
      body: tr('Sur le mur du décor ou dans un coin de l’image.'),
      picture: (
        // Close on the corner: at this size the logo would not be seen on the whole render.
        <Picture
          src="/features/votre-fond-logo.webp"
          alt={tr('Rendu : le coupé garé dans le showroom importé, avec le logo « Votre garage » en bas à droite')}
          className="origin-bottom-right scale-[2]"
        />
      ),
    },
    ...(withVideo ? [{
      title: tr('La vidéo de vente'),
      body: withVoice
        ? tr('Vos images montées, avec une phrase pour chacune et une voix qui la dit. Prête pour vos annonces et vos réseaux.')
        : tr('Vos images montées en musique, prêtes à publier.'),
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
    }] : []),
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
              {withVideo ? tr('Tout le parcours, du parking à la vidéo.') : tr('Tout le parcours, du parking à l’annonce.')}
            </h2>
            <p className="mt-6 max-w-[32em] text-base text-as-cream/85 md:text-xl">
              {recap
                ? fr(tr('Un téléphone suffit. Regardez l’application en 48 secondes, puis suivez le chemin : au bout, votre véhicule est prêt à publier.'))
                : fr(tr('Un téléphone suffit. Suivez le chemin : au bout, votre véhicule est prêt à publier.'))}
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
            ) : withVideo ? <PresentationDemo playerClassName={PHONE} captionClassName="mt-4 text-as-cream/80" /> : <GuidedScreen />}
          </div>
        </div>
      </div>

      <ol
        // Focusable only by its links; the row scrolls sideways under 1024 px.
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-[clamp(20px,4vw,48px)] pb-14 pt-2 [scrollbar-width:none] md:pb-16 lg:gap-6 lg:overflow-visible"
      >
        {steps.map((s, i) => (
          <li key={s.title} className="relative w-[74vw] max-w-[20rem] shrink-0 snap-center lg:w-auto lg:max-w-none lg:flex-1 lg:shrink">
            {/* The road: one line from the left edge of the screen to the right one, a stop per step. */}
            <span aria-hidden className={cn('absolute top-[1.375rem] h-0.5 bg-as-action', i === 0 ? '-left-[clamp(20px,4vw,48px)]' : '-left-6', i === steps.length - 1 ? '-right-[clamp(20px,4vw,48px)]' : 'right-0')} />
            <p className="relative inline-flex h-11 items-center rounded-full bg-as-action px-4 text-[15px] font-bold text-as-ink">{tr('Étape {0}', [i + 1])}</p>
            <div className="mt-5">{s.picture}</div>
            <h3 className={cn(H3, 'mt-5 text-as-cream')}>{s.title}</h3>
            <p className="mt-2 text-base text-as-cream/75">{fr(s.body)}</p>
            {s.link}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The video's box as a phone: a thick dark case and a thin light edge, nothing more. */
const PHONE = 'rounded-[2.25rem] bg-as-night p-2.5 ring-1 ring-as-cream/30 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.9)] [&_video]:rounded-[1.75rem] [&_video]:ring-0'

function Picture({ src, alt, className, children }: { src: string; alt: string; className?: string; children?: ReactNode }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-as-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={800} height={600} loading="lazy" decoding="async" className={cn('block h-full w-full object-cover', className)} />
      {children}
    </div>
  )
}
