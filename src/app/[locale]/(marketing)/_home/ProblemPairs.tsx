import { comparePicture, compareThumb, decorName, type CarId, type DecorSlug } from '@/lib/showcase'
import { fr } from '@/lib/typo'

// What a lot photo says about the car, and what the render says instead: three faults dealers
// recognise, each shown on a real render with its original photo inset in the corner.
const PAIRS: { car: CarId; decor: DecorSlug; title: string; body: string; beforeAlt: string }[] = [
  {
    car: 'berline',
    decor: 'showroom-lumiere',
    title: 'Les voisines dans le cadre',
    body: "L'œil compare votre voiture à celles garées à côté. En showroom, il ne voit plus qu'elle.",
    beforeAlt: "Photo d'origine : berline blanche entre d'autres voitures sur un parking",
  },
  {
    car: 'sportive',
    decor: 'studio-blanc',
    title: 'Le ciel gris, le sol mouillé',
    body: 'Une photo prise un jour de pluie donne une annonce terne. Le décor, lui, est toujours bien éclairé.',
    beforeAlt: "Photo d'origine : compacte rouge sur un parc, ciel gris et sol mouillé",
  },
  {
    car: 'citadine',
    decor: 'showroom-nuit',
    title: 'Le grillage et les entrepôts',
    body: "L'arrière-plan dit « parc d'occasion ». Le rendu dit « concession ».",
    beforeAlt: "Photo d'origine : citadine grise devant un grillage et un entrepôt",
  },
]

export function ProblemPairs() {
  return (
    <ul className="mt-12 grid gap-8 md:grid-cols-3 md:gap-6">
      {PAIRS.map(p => (
        <li key={p.car}>
          <figure>
            <div className="relative overflow-hidden rounded-img bg-as-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/compare/${p.car}/${p.decor}-sm.webp`}
                srcSet={comparePicture(p.car, p.decor).srcSet}
                sizes="(min-width: 768px) 33vw, calc(100vw - 32px)"
                alt={`Rendu VirtuAuto dans le décor ${decorName(p.decor)}`}
                width={1000}
                height={750}
                loading="lazy"
                decoding="async"
                className="block aspect-[4/3] w-full object-cover"
              />
              <div className="absolute bottom-3 left-3 w-[34%] overflow-hidden rounded-img shadow-[0_8px_24px_-8px_rgba(0,0,0,0.6)] ring-2 ring-as-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={compareThumb(p.car, 'before')}
                  srcSet={`${compareThumb(p.car, 'before')} 240w, /compare/${p.car}/before-md.webp 720w`}
                  sizes="(min-width: 768px) 12vw, 31vw"
                  alt={p.beforeAlt}
                  width={240}
                  height={180}
                  loading="lazy"
                  decoding="async"
                  className="block aspect-[4/3] w-full object-cover"
                />
                <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-white">Avant</span>
              </div>
            </div>
            <figcaption className="mt-4">
              <h3 className="font-display text-[24px] font-extrabold leading-[1.05] text-as-ink">{p.title}</h3>
              <p className="mt-2 leading-relaxed text-as-muted">{fr(p.body)}</p>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  )
}
