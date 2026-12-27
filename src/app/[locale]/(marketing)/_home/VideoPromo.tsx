import { cn } from '@/lib/utils'
import { H2, SOFT } from '@/components/croquis/styles'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { MAX_SECONDS } from '@/lib/presentation-video/plan'
import { DEMO_COMMENTARY } from '@/lib/presentation-video/demo'
import { fr } from '@/lib/typo'
import { TrackedLink } from '../_components/TrackedLink'

// The presentation video (/app/video), promoted on the home and on /features: the renders of one car
// become a film with a spoken commentary, in the manner of a car programme (no programme is named: the
// names are trademarks). The film is the product's own, drawn by scripts/marketing/demo/
// presentation-videos.ts; it has no voice yet, and the caption says so. It only plays when asked:
// the hero's slider is the page's one automatic movement (DESIGN.md).
const POINTS = [
  trKey('Indiquez la marque, le modèle, l’année et la motorisation : VirtuAuto propose le commentaire.'),
  trKey('Ajoutez ce qui distingue votre voiture : kilométrage, options, entretien. Vous relisez et corrigez tout.'),
  trKey('Voix off et musique sont comprises, en format vertical, carré ou paysage.'),
]

export async function VideoPromo({ videoCost, commentaryCost }: { videoCost: number; commentaryCost: number }) {
  const tr = await getTr()
  const film = `/video/presentation-${tr.locale}`
  return (
    <section id="video" aria-labelledby="video-title" className="on-ink section-y bg-as-ink text-as-cream">
      <div className="page-container grid grid-cols-1 items-center gap-x-16 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 id="video-title" className={cn(H2, 'text-as-cream')}>{tr('Votre voiture, présentée comme dans une émission auto.')}</h2>
          <p className="mt-4 max-w-[38em] text-base text-as-cream/80 md:text-xl">
            {fr(tr('Vos rendus deviennent une vidéo de {0} secondes au plus, avec une voix off qui raconte la voiture : moteur, puissance, boîte, coffre, équipements. Sans caméra, sans micro et sans montage.', [MAX_SECONDS]))}
          </p>
          <ul className="mt-6 space-y-3 text-base">
            {POINTS.map(p => (
              <li key={p} className="border-l-2 border-as-action pl-4">{fr(tr(p))}</li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <TrackedLink href="/signup" ctaId="video_signup" label="Créer un compte gratuit" location="video" className="btn btn-primary">
              {tr('Créer un compte gratuit')}
            </TrackedLink>
            <p className="text-sm text-as-sand">
              {fr(tr('{0} crédits la vidéo avec voix off, {1} sans commentaire', [videoCost + commentaryCost, videoCost]))}
            </p>
          </div>
        </div>
        <figure className="mx-auto w-full max-w-[19rem] lg:col-span-5">
          <video
            controls
            playsInline
            preload="none"
            poster={`${film}.webp`}
            width={720}
            height={1280}
            aria-label={tr('Vidéo de démonstration : une compacte rouge dans un showroom, ses caractéristiques affichées à l’écran')}
            className="block aspect-[9/16] w-full rounded-img bg-as-ink object-cover"
          >
            <source src={`${film}.mp4`} type="video/mp4" />
            {DEMO_COMMENTARY[tr.locale].join(' ')}
          </video>
          <figcaption className={cn('mt-3 text-sm', SOFT, 'text-as-cream/70')}>
            {fr(tr('Vraie vidéo VirtuAuto, montrée ici avec sa musique, sans la voix. La voiture et ses caractéristiques sont un exemple.'))}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
