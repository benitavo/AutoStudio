import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Check } from '@/components/site/Section'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// What VirtuAuto does beyond the background, each shown on a real output of the editor. The
// captions say what is real and what was made for the demonstration.
// flip: start the image left/right alternation on the other side (when a page puts a row before these).
export async function Features({ retouchCost, videoCost, level = 'h3', flip = false, className }: { retouchCost: number; videoCost: number | null; level?: 'h2' | 'h3'; flip?: boolean; className?: string }) {
  const tr = await getTr()
  const credits = (n: number) => tr('{0} crédit{1}', [n, n > 1 ? 's' : ''])
  return (
    <div className={cn('mt-14 flex flex-col gap-20 sm:gap-24', className)}>
      <Row
        level={level}
        reverse={flip}
        id="votre-fond"
        title={tr('Votre showroom, votre logo')}
        body={tr('Nos décors ne vous ressemblent pas ? Importez une photo de votre showroom, de votre atelier ou de votre cour : VirtuAuto y installe chaque voiture, avec la lumière et les ombres du lieu.')}
        points={[
          tr('Votre fond est mémorisé : une fois, puis un clic par voiture'),
          tr("Votre logo sur le mur du décor, ou posé tel quel dans un coin de l'image"),
          tr('Toutes vos annonces portent votre lieu et votre marque'),
        ]}
        caption={tr("Vrai rendu VirtuAuto, logo posé dans le coin par le même code que l'application. Pour la démonstration, le showroom et la photo du coupé ont été générés et le logo « Votre garage » est fictif.")}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-medium text-as-muted">
          <Tile src="/compare/custom/fond-sm.webp" alt={tr("Photo d'un showroom vide, importée comme fond")} label={tr('Votre fond')} />
          <span aria-hidden="true" className="text-xl text-as-muted">+</span>
          <Tile src="/compare/custom/photo-sm.webp" alt={tr("Photo d'un coupé gris prise sur un parc")} label={tr('Votre photo')} />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/features/votre-fond-logo.webp"
          alt={tr('Rendu : le coupé garé dans le showroom importé, avec le logo « Votre garage » en bas à droite')}
          width={1600}
          height={1200}
          loading="lazy"
          decoding="async"
          className="mt-3 block aspect-[4/3] w-full rounded-img object-cover"
        />
      </Row>

      <Row
        level={level}
        id="retouche"
        reverse={!flip}
        title={tr('Une retouche, en une phrase')}
        body={tr("Un reflet, une lumière trop froide ? Décrivez la correction en une phrase : VirtuAuto l'applique au rendu, avec pour consigne de garder le reste. Chaque retouche crée une nouvelle version, l'ancienne reste disponible.")}
        points={[
          tr('« Rends la lumière plus chaude »'),
          tr('« Atténue les reflets sur le pare-brise »'),
          tr("{0} par retouche. Relisez l'image avant de la publier.", [credits(retouchCost)]),
        ]}
        caption={tr("Retouche réelle d'un rendu dans le décor showroom lumière. À gauche le rendu, à droite le même après la consigne « Rends la lumière plus chaude et plus douce, comme en fin de journée ».")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/features/retouche.webp"
          alt={tr('Une citadine grise en showroom : à gauche le rendu, à droite le même après une retouche de la lumière, plus chaude')}
          width={1600}
          height={1200}
          loading="lazy"
          decoding="async"
          className="block aspect-[4/3] w-full rounded-img object-cover"
        />
      </Row>

      {videoCost != null && <Row
        level={level}
        reverse={flip}
        id="reseaux"
        title={tr('Une vidéo pour vos réseaux')}
        body={tr("Chaque rendu peut devenir une courte vidéo : la photo d'origine, le rendu, puis une carte de fin avec votre logo et votre message. Au format Reel, Story, paysage ou carré, prête à publier sans montage.")}
        points={[
          tr('Environ 12 secondes, musique au choix'),
          tr('Votre logo, votre nom et votre appel à l’action'),
          tr('{0} par vidéo, un texte de publication proposé en plus', [credits(videoCost)]),
        ]}
        caption={tr("Maquette d'une vidéo verticale à partir d'un vrai rendu (image fixe).")}
      >
        <PhoneMockup />
      </Row>}
    </div>
  )
}

export function Row({
  id,
  level = 'h3',
  title,
  body,
  points,
  caption,
  reverse,
  children,
}: {
  id: string
  level?: 'h2' | 'h3'
  title: string
  body: string
  points: string[]
  caption: string
  reverse?: boolean
  children: ReactNode
}) {
  const Heading = level
  return (
    <article id={id} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
      <figure className={cn(reverse && 'lg:order-2')}>
        {children}
        <figcaption className="mt-3 text-sm leading-relaxed text-as-muted">{fr(caption)}</figcaption>
      </figure>
      <div className={cn('max-w-xl', reverse && 'lg:order-1')}>
        <Heading className="font-display text-[32px] font-extrabold leading-[1.02] text-as-ink text-balance md:text-[40px]">{fr(title)}</Heading>
        <p className="mt-4 text-lg leading-relaxed text-as-muted">{fr(body)}</p>
        <ul className="mt-6 flex flex-col gap-3 text-as-ink">
          {points.map(p => (
            <li key={p} className="flex gap-3">
              <Check />
              <span>{fr(p)}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}

function Tile({ src, alt, label }: { src: string; alt: string; label: string }) {
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={800} height={600} loading="lazy" decoding="async" className="block aspect-[4/3] w-full rounded-img object-cover" />
      <span className="mt-1.5 block">{label}</span>
    </div>
  )
}

// A phone showing the reel's "after" moment as a story: the render across the screen over a blurred
// copy of itself, the account at the top and the video's three parts (before, after, end card) as
// the progress bar.
async function PhoneMockup() {
  const tr = await getTr()
  const render = '/compare/coupe/showroom-nuit-sm.webp'
  return (
    <div className="flex justify-center rounded-img border border-as-line bg-as-surface px-6 py-10">
      <div className="relative w-[min(100%,17rem)] rounded-[2.25rem] bg-as-ink p-2.5 shadow-[0_30px_60px_-30px_rgba(21,23,26,0.6)]">
        <div className="relative aspect-[9/16] overflow-hidden rounded-[1.75rem] bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={render} alt="" width={1000} height={750} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-2xl" />
          <div className="absolute inset-x-3 top-4 flex gap-1" aria-hidden="true">
            <span className="h-[3px] flex-1 rounded-full bg-white" />
            <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
              <span className="block h-full w-3/5 bg-white" />
            </span>
            <span className="h-[3px] flex-1 rounded-full bg-white/35" />
          </div>
          <div className="absolute inset-x-3 top-8 flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-as-action text-[0.625rem] font-extrabold text-as-ink" aria-hidden="true">VG</span>
            <span className="text-xs font-semibold text-white">{tr('Votre garage')}</span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={render}
            alt={tr("Écran de téléphone : le rendu d'un coupé dans le showroom du soir, au format vertical, avec le nom du garage")}
            width={1000}
            height={750}
            loading="lazy"
            decoding="async"
            className="absolute inset-x-0 top-1/2 block w-full -translate-y-1/2"
          />
        </div>
      </div>
    </div>
  )
}
