import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { HandArrow } from '@/components/croquis/HandArrow'
import { H2, H3, NOTE, RULE, SOFT, TEXT_LINK } from '@/components/croquis/styles'
import { GuidedScreen } from '@/components/site/GuidedAngles'
import { PresentationPlayer } from '@/components/site/PresentationPlayer'
import { Link } from '@/i18n/routing'
import { isTranslatedPath } from '@/i18n/routing-config'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { TrackedLink } from '../_components/TrackedLink'

// The whole journey, from the car park to the video (30/12/2026). It replaced, on the home, the
// guided shoot's fourteen views, the annotated render, the retouch, the dealer's own showroom, the
// batch and the presentation video, all but the annotated render still told in full on the features
// page: the home stays simple, one sentence a step. First the
// recap video of the app's screens, then the same steps as a path: pictures left and right in turn,
// joined by a dashed line, the layout videotour.ai gives its own steps.
//
// The recap's texts and app are in the picture, so an edition shows it only once a video exists in
// its language (public/features/video/recap-<locale>.mp4 and .webp): the others show the path alone.
// To add one, drop its two files and list it here.
const RECAP_LOCALES: readonly string[] = ['fr']

interface Step { title: string; body: string; visual: ReactNode; link?: ReactNode }

/** withVideo, withVoice: whether the presentation video and its voice are on sale. */
export async function Journey({ withVideo, withVoice }: { withVideo: boolean; withVoice: boolean }) {
  const tr = await getTr()
  const recap = withVideo && RECAP_LOCALES.includes(tr.locale) ? `/features/video/recap-${tr.locale}` : null
  const steps: Step[] = [
    {
      title: tr('14 photos guidées'),
      body: tr('7 autour de la voiture, 7 dans l’habitacle. Un gabarit montre où vous placer, et le téléphone prévient s’il est trop haut ou trop bas.'),
      visual: <GuidedScreen />,
      link: (tr.locale === 'fr' || isTranslatedPath('/features', tr.locale)) && (
        <Link href="/features#photos-guidees" className={cn(TEXT_LINK, 'mt-3 inline-flex min-h-11 items-center rounded-img text-base')}>
          {tr('Voir les 14 angles un par un')}
        </Link>
      ),
    },
    {
      title: tr('Un décor de concession'),
      body: tr('Choisissez un décor prêt, ou une photo de votre propre showroom. Seul le fond change, pas la voiture. Jusqu’à vingt photos d’un coup.'),
      visual: (
        <Picture
          src="/features/generation.webp"
          alt={tr('Un coupé gris : à gauche la photo prise sur un parc, à droite le rendu VirtuAuto dans le showroom du soir')}
        />
      ),
    },
    {
      title: tr('La retouche en une phrase'),
      body: tr('Écrivez ce que vous voulez, par exemple une lumière plus chaude.'),
      visual: (
        // A closer view of the real retouch.
        <Picture
          src="/features/retouche.webp"
          alt={tr('Le rendu d’une citadine grise après la retouche, dans une lumière plus chaude')}
          className="origin-right scale-[1.25]"
        >
          <p className="absolute inset-x-4 bottom-4 rounded-card bg-as-surface px-4 py-3 text-base font-medium text-as-ink shadow-lg">
            {tr('« Rends la lumière plus chaude »')}
          </p>
        </Picture>
      ),
    },
    {
      title: tr('Votre logo'),
      body: tr('Sur le mur du décor ou dans un coin de l’image.'),
      visual: (
        <Picture
          src="/features/votre-fond-logo.webp"
          alt={tr('Rendu : le coupé garé dans le showroom importé, avec le logo « Votre garage » en bas à droite')}
          className="origin-bottom-right scale-[1.6]"
        />
      ),
    },
    ...(withVideo ? [{
      title: tr('La vidéo de vente'),
      body: withVoice
        ? tr('Vos images montées, avec une phrase pour chacune et une voix qui la dit. Prête pour vos annonces et vos réseaux.')
        : tr('Vos images montées en musique, prêtes à publier.'),
      visual: (
        <PresentationPlayer
          src={`/exemples/suv-gris-landscape-${tr.locale}.mp4`}
          poster={`/exemples/suv-gris-landscape-${tr.locale}.webp`}
          label={tr('Vidéo d’exemple : un SUV gris dans le showroom du soir')}
          soundLabel={tr('Écouter avec le son')}
          format="landscape"
          compact
        />
      ),
    }] : []),
  ]
  return (
    <section id="parcours" aria-labelledby="parcours-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <div className={cn(recap && 'grid grid-cols-1 items-center gap-x-10 gap-y-10 lg:grid-cols-12')}>
          <div className="lg:col-span-7">
            <h2 id="parcours-title" className={cn(H2, 'max-w-[12em]')}>
              {withVideo ? tr('Tout le parcours, du parking à la vidéo.') : tr('Tout le parcours, du parking à l’annonce.')}
            </h2>
            <p className={cn('mt-4 max-w-[34em] text-base md:text-xl', SOFT)}>
              {recap
                ? fr(tr('Un téléphone suffit. Regardez l’application en 48 secondes, puis suivez le chemin : au bout, votre véhicule est prêt à publier.'))
                : fr(tr('Un téléphone suffit. Suivez le chemin : au bout, votre véhicule est prêt à publier.'))}
            </p>
            <TrackedLink href="/signup" ctaId="journey_signup" label="Essayer avec vos photos" location="journey" className="btn btn-primary btn-lg mt-8">
              {tr('Essayer avec vos photos')}
            </TrackedLink>
          </div>
          {recap && (
            <figure className="mx-auto w-full max-w-[20rem] lg:col-span-5">
              <PresentationPlayer
                src={`${recap}.mp4`}
                poster={`${recap}.webp`}
                label={tr('Vidéo récapitulative : les photos guidées, le décor, la retouche, le logo et la vidéo avec voix, dans l’application')}
                soundLabel={tr('Écouter avec le son')}
              />
              <figcaption className={cn(NOTE, 'mt-3 text-center')}>{fr(tr('Voitures et garage d’exemple.'))}</figcaption>
            </figure>
          )}
        </div>

        <ol className="mt-14 lg:mt-20">
          {steps.map((s, i) => {
            const pictureLeft = i % 2 === 0
            return (
              <Fragment key={s.title}>
                <li className="grid grid-cols-1 items-center gap-x-16 gap-y-5 lg:grid-cols-2">
                  <div className={cn('order-2', pictureLeft ? 'lg:order-2' : 'lg:order-1')}>
                    <p className="inline-flex rounded-full border-2 border-as-action px-4 py-1 text-base font-semibold text-as-ink">{tr('Étape {0}', [i + 1])}</p>
                    <h3 className={cn(H3, 'mt-4 md:text-[36px]')}>{s.title}</h3>
                    <p className={cn('mt-2 max-w-[30em] text-base md:text-lg', SOFT)}>{fr(s.body)}</p>
                    {s.link}
                  </div>
                  <div className={cn('order-1', pictureLeft ? 'lg:order-1' : 'lg:order-2')}>{s.visual}</div>
                </li>
                {i < steps.length - 1 && (
                  <li role="presentation" aria-hidden className="text-as-amber">
                    <HandArrow dir="down" className="mx-auto my-8 h-14 w-12 lg:hidden" />
                    <Connector toRight={pictureLeft} />
                  </li>
                )}
              </Fragment>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

/** The dashed line from under one picture to above the next, on the other side. */
function Connector({ toRight }: { toRight: boolean }) {
  return (
    <svg viewBox="-8 0 620 130" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      className={cn('mx-auto my-4 hidden w-1/2 lg:block', !toRight && '-scale-x-100')}>
      <path d="M2 6 C 4 70, 90 66, 300 64 S 594 58, 596 118" strokeDasharray="9 10" />
      <path d="M585 108 L 596 122 L 606 107" />
    </svg>
  )
}

function Picture({ src, alt, className, children }: { src: string; alt: string; className?: string; children?: ReactNode }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-img bg-as-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={1600} height={1200} loading="lazy" decoding="async" className={cn('block h-full w-full object-cover', className)} />
      {children}
    </div>
  )
}
