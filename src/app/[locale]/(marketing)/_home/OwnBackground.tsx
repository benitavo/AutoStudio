import { cn } from '@/lib/utils'
import { H2, NOTE, RULE, SOFT } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { BatchGrid } from './BatchGrid'
import { TimeCalculator } from './BatchCalculator'

// The dealer's own showroom and logo, then the batch of up to twenty photos: the home's content of
// 13/12/2026 in the croquis layout. The demo's background is a dealer showroom photographed at an
// angle, sent as is like the product does (public/compare/custom, ASSETS.md); the note says how to
// shoot one so the car parks square.
const POINTS = [
  trKey('Votre fond est mémorisé : une fois, puis un clic par voiture'),
  trKey('Votre logo, enregistré dans le kit de marque, est posé tel quel dans le coin de votre choix, jamais redessiné par l’IA'),
  trKey('Toutes vos annonces portent votre lieu et votre marque'),
]

export async function OwnBackground() {
  const tr = await getTr()
  return (
    <>
      <section id="votre-fond" aria-labelledby="votre-fond-title" className={cn('section-y', RULE)}>
        <div className="page-container grid grid-cols-1 items-center gap-x-10 gap-y-8 lg:grid-cols-12">
          <div className="lg:order-2 lg:col-span-5">
            <h2 id="votre-fond-title" className={H2}>{tr('Votre showroom, votre logo.')}</h2>
            <p className={cn('mt-4 text-base md:text-xl', SOFT)}>
              {fr(tr('Les quatre décors ne vous ressemblent pas ? Importez une photo de votre showroom, de votre atelier ou de votre cour : AutoStudio y installe chaque voiture, avec la lumière et les ombres du lieu.'))}
            </p>
            <ul className="mt-5 space-y-2 text-base">
              {POINTS.map(p => (
                <li key={p} className="border-l-2 border-as-action pl-4">{fr(tr(p))}</li>
              ))}
            </ul>
            <p className={cn(NOTE, 'mt-5')}>
              {fr(tr('Photographiez votre showroom vide de trois quarts, sous le même angle que vos voitures, pour qu’elles s’y garent droites.'))}
            </p>
          </div>
          {/* The title first on a phone; the picture on the left from lg up. */}
          <figure className="lg:order-1 lg:col-span-7">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-medium text-as-muted">
              <Tile src="/compare/custom/fond-sm.webp" alt={tr("Photo d'un showroom de concession vide, prise de trois quarts, importée comme fond")} label={tr('Votre fond')} />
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
            <figcaption className={cn('mt-2 text-sm', SOFT)}>
              {fr(tr('Vrai rendu AutoStudio, logo posé par le même code que l’éditeur. Pour la démonstration, le showroom et la photo du coupé ont été générés et le logo « Votre garage » est fictif.'))}
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="lot" aria-labelledby="lot-title" className={cn('section-y', RULE)}>
        <div className="page-container">
          <div className="grid grid-cols-1 items-center gap-x-10 gap-y-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 id="lot-title" className={H2}>{tr('Toute l\'annonce d\'un coup.')}</h2>
              <p className={cn('mt-4 text-base md:text-xl', SOFT)}>
                {fr(tr('Glissez toutes les vues d’un véhicule, jusqu’à vingt photos. Elles sont rendues dans le même décor, quatre à la fois : quelques minutes pour toute l’annonce, puis téléchargez tout en un fichier.'))}
              </p>
            </div>
            <div className="lg:col-span-7">
              <BatchGrid />
            </div>
          </div>
          <div className="mt-12">
            <TimeCalculator />
          </div>
        </div>
      </section>
    </>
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
