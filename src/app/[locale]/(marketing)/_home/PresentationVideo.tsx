import { cn } from '@/lib/utils'
import { HandArrow } from '@/components/croquis/HandArrow'
import { NOTE } from '@/components/croquis/styles'
import { PresentationDemo } from '@/components/site/PresentationDemo'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { TrackedLink } from '../_components/TrackedLink'

// The presentation video (/app/video): shown only while it is on sale, and its text and voice only
// while that option is (costs from AiFeature, null when an admin switched one off).
// Drawn as what goes in and what comes out (29/12/2026): the six photos the example video was made
// from, a pen arrow, then the video itself playing. A poster beside a column of text did not say
// that photos become a video; the steps come after, for whoever wants the detail.

// The X-Trail's original photos (Wikimedia Commons, CC0, ASSETS.md): five went through VirtuAuto in
// the Studio noir decor, the console was kept as it is, as the video's report order shows them.
const PHOTOS = [
  { file: '1-trois-quarts-avant-gauche', alt: trKey('Photo d’origine, trois quarts avant, dans une galerie marchande') },
  { file: '2-avant', alt: trKey('Photo d’origine, de face') },
  { file: '3-profil-droit', alt: trKey('Photo d’origine, de profil') },
  { file: '4-trois-quarts-arriere-droit', alt: trKey('Photo d’origine, trois quarts arrière') },
  { file: '5-arriere', alt: trKey('Photo d’origine, de l’arrière') },
  { file: '6-console-centrale', alt: trKey('Photo d’origine de la console centrale') },
]

/** needsPaidCredits: the month's free credits don't pay for one, which the price line then says. */
export async function PresentationVideo({ videoCost, textCost, needsPaidCredits }: { videoCost: number; textCost: number | null; needsPaidCredits: boolean }) {
  const tr = await getTr()
  const steps = [
    { title: tr('Choisissez les images'), body: tr('De 1 à 10 images de la même voiture : l’extérieur dans un seul décor, l’intérieur tel que vous l’avez photographié. VirtuAuto les range dans l’ordre d’un essai, que vous pouvez changer.') },
    ...(textCost != null ? [
      { title: tr('Indiquez le véhicule'), body: tr('Marque, modèle, année, et si vous voulez la motorisation, le kilométrage et les points forts de la voiture. VirtuAuto écrit une phrase par image, sur ce qu’elle montre. Vous la corrigez ou vous écrivez la vôtre.') },
      { title: tr('Ajoutez la voix'), body: tr('Une voix de reportage dit chaque phrase pendant que son image est à l’écran, au-dessus de la musique. En français, anglais, espagnol, portugais, italien ou allemand.') },
    ] : []),
  ]
  return (
    <section id="video" aria-labelledby="video-title" className="section-y on-ink bg-as-ink text-as-cream">
      <div className="page-container">
        <h2 id="video-title" className="max-w-[16em] font-display text-[40px] font-extrabold leading-[1] text-balance md:text-[56px]">
          {textCost != null ? tr('Vos photos deviennent une vidéo d’annonce, avec une voix.') : tr('Vos photos deviennent une vidéo d’annonce.')}
        </h2>
        <p className="mt-4 max-w-[38em] text-base text-as-cream/80 md:text-xl">
          {fr(tr('Un petit reportage de 15 à 60 secondes, au choix, vertical, carré ou en paysage, prêt pour vos annonces et vos réseaux. Sans tournage ni montage.'))}
        </p>

        <div className="mt-10 grid grid-cols-1 items-center gap-y-6 lg:mt-14 lg:grid-cols-12 lg:gap-x-6">
          <figure className="lg:col-span-5">
            <p className={cn(NOTE, 'mb-3 text-[20px] text-as-sand')}>{tr('Les photos de départ')}</p>
            <ul className="grid grid-cols-3 gap-2">
              {PHOTOS.map(p => (
                <li key={p.file}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/features/video/photos/${p.file}.webp`}
                    alt={tr(p.alt)}
                    width={480}
                    height={360}
                    loading="lazy"
                    decoding="async"
                    className="block aspect-[4/3] w-full rounded-img object-cover"
                  />
                </li>
              ))}
            </ul>
            <figcaption className={cn(NOTE, 'mt-3 text-as-cream/85')}>
              {fr(tr('Cinq photos d’un Nissan X-Trail prises dans une galerie marchande, et une de sa console.'))}
            </figcaption>
          </figure>

          <div className="flex items-center justify-center gap-4 text-as-sand lg:col-span-2 lg:flex-col lg:gap-3">
            <HandArrow dir="down" className="h-14 w-12 lg:hidden" />
            <HandArrow dir="right" className="hidden h-10 w-28 lg:block" />
            <p className={cn(NOTE, 'max-w-[14em] text-as-cream/85 lg:text-center')}>
              {fr(textCost != null
                ? tr('Studio noir pour l’extérieur, une phrase et la voix pour chaque image.')
                : tr('Studio noir pour l’extérieur, puis le montage en musique.'))}
            </p>
          </div>

          <div className="lg:col-span-5">
            <p className={cn(NOTE, 'mx-auto mb-3 max-w-[20rem] text-[20px] text-as-sand')}>{tr('La vidéo que VirtuAuto en a faite')}</p>
            <PresentationDemo captionClassName="text-as-cream/70" />
          </div>
        </div>

        <ol className="mt-14 grid grid-cols-1 gap-8 border-t border-as-cream/15 pt-10 md:grid-cols-3 md:gap-10">
          {steps.map((s, i) => (
            <li key={s.title}>
              <h3 className="font-display text-[28px] font-extrabold leading-[1.05]"><span className="text-as-sand">{i + 1}</span> {s.title}</h3>
              <p className="mt-1.5 text-base text-as-cream/75">{fr(s.body)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          <TrackedLink href="/signup" ctaId="video_signup" label="Essayer avec vos photos" location="video" className="btn btn-primary btn-lg">
            {tr('Essayer avec vos photos')}
          </TrackedLink>
          <p className="text-sm text-as-cream/70">
            {textCost != null
              ? fr(tr('Coût en crédits : {0} par vidéo, {1} de plus avec le texte et la voix. La musique est comprise.', [videoCost, textCost]))
              : fr(tr('Coût en crédits : {0} par vidéo. La musique est comprise.', [videoCost]))}
            {needsPaidCredits && <> {tr('L’offre gratuite n’y suffit pas : il faut un pack ou un forfait.')}</>}
          </p>
        </div>
      </div>
    </section>
  )
}
