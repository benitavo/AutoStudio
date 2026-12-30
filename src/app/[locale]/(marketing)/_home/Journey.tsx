import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { H2, H3, NOTE, RULE, SOFT, TEXT_LINK } from '@/components/croquis/styles'
import { OUTLINES } from '@/components/app/guided-shoot-outlines'
import { GuidedScreen } from '@/components/site/GuidedAngles'
import { PresentationDemo } from '@/components/site/PresentationDemo'
import { PresentationPlayer } from '@/components/site/PresentationPlayer'
import { Link } from '@/i18n/routing'
import { isTranslatedPath } from '@/i18n/routing-config'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { TrackedLink } from '../_components/TrackedLink'

// The whole journey, from the car park to the video (30/12/2026): the video on one side, and beside
// it the five steps as a short path, one picture and a sentence or two each, joined by a dashed line
// (videotour.ai links its own steps that way). It replaced seven sections of the home, which had to
// be short and simple; the features page still tells most of them in full.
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
        <Link href="/features#photos-guidees" className={cn(TEXT_LINK, 'inline-flex min-h-11 items-center rounded-img text-base')}>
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
          src={`/exemples/suv-gris-landscape-${tr.locale}.webp`}
          alt={tr('Vidéo d’exemple : un SUV gris dans le showroom du soir')}
        />
      ),
    }] : []),
  ]
  return (
    <section id="parcours" aria-labelledby="parcours-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <h2 id="parcours-title" className={H2}>
          {withVideo ? tr('Tout le parcours, du parking à la vidéo.') : tr('Tout le parcours, du parking à l’annonce.')}
        </h2>
        <p className={cn('mt-4 max-w-[38em] text-base md:text-xl', SOFT)}>
          {recap
            ? fr(tr('Un téléphone suffit. Regardez l’application en 48 secondes, puis suivez le chemin : au bout, votre véhicule est prêt à publier.'))
            : fr(tr('Un téléphone suffit. Suivez le chemin : au bout, votre véhicule est prêt à publier.'))}
        </p>

        <div className="mt-10 grid grid-cols-1 items-center gap-x-14 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            {recap ? (
              <figure className="mx-auto w-full max-w-[18rem] sm:max-w-[23rem]">
                <PresentationPlayer
                  src={`${recap}.mp4`}
                  poster={`${recap}.webp`}
                  label={tr('Vidéo récapitulative : les photos guidées, le décor, la retouche, le logo et la vidéo avec voix, dans l’application')}
                  soundLabel={tr('Écouter avec le son')}
                />
                <figcaption className={cn(NOTE, 'mt-3 text-center')}>{fr(tr('Voitures et garage d’exemple.'))}</figcaption>
              </figure>
            ) : withVideo ? <PresentationDemo /> : <GuidedScreen />}
          </div>

          <div className="lg:col-span-7">
            <ol>
              {steps.map((s, i) => (
                <li key={s.title} className="relative grid grid-cols-[7rem_1fr] items-start gap-x-5 pb-7 last:pb-0 sm:grid-cols-[10.5rem_1fr] sm:gap-x-7">
                  {/* The dashed path, from this picture down to the next: the pictures cover the rest. */}
                  {i < steps.length - 1 && (
                    <span aria-hidden className="absolute bottom-0 left-14 top-0 border-l-2 border-dashed border-as-amber sm:left-[5.25rem]" />
                  )}
                  <div className="relative">{s.picture}</div>
                  <div>
                    <p className="text-sm font-semibold text-as-amber">{tr('Étape {0}', [i + 1])}</p>
                    <h3 className={cn(H3, 'text-[22px] leading-tight md:text-[26px]')}>{s.title}</h3>
                    <p className={cn('mt-1 text-base', SOFT)}>{fr(s.body)}</p>
                    {s.link}
                  </div>
                </li>
              ))}
            </ol>
            <TrackedLink href="/signup" ctaId="journey_signup" label="Essayer avec vos photos" location="journey" className="btn btn-primary btn-lg mt-8">
              {tr('Essayer avec vos photos')}
            </TrackedLink>
          </div>
        </div>
      </div>
    </section>
  )
}

function Picture({ src, alt, className, children }: { src: string; alt: string; className?: string; children?: ReactNode }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-img bg-as-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={800} height={600} loading="lazy" decoding="async" className={cn('block h-full w-full object-cover', className)} />
      {children}
    </div>
  )
}
