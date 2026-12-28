import { cn } from '@/lib/utils'
import { HandArrow } from '@/components/croquis/HandArrow'
import { H2, H3, NOTE, RULE, SOFT } from '@/components/croquis/styles'
import { DECORS } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'

// The editor's real sequence in three steps, drawn as on Florelis: a picture per step, pen arrows
// between them, the checks the product really makes in the middle box, and a hand note on the
// refusal of a photo without a car (no credit is taken). The numbers are there because the order
// is the point.
const SIZES = '(min-width: 1024px) 380px, calc(100vw - 40px)'

// Only what the product really checks before a render: the car's presence and its angle
// (photo-check.server.ts), and the file's real image format (image-validation.ts). The framing is
// imposed on the render, not checked, so it is not listed.
const CHECKS = [
  trKey('Qu’il y a bien une voiture sur la photo : sinon, rien n’est débité'),
  trKey('L’angle de la voiture, pour lui présenter le showroom sous le même angle'),
  trKey('Que le fichier est bien une photo, d’après son contenu et non son nom'),
]

export async function ThreeSteps() {
  const tr = await getTr()
  return (
    <section id="comment-ca-marche" aria-labelledby="etapes-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <h2 id="etapes-title" className={cn(H2, 'max-w-[14em]')}>{tr('Trois temps, sans studio ni logiciel.')}</h2>
        <p className={cn('mt-4 max-w-[38em] text-base md:text-xl', SOFT)}>
          {tr('Tout se fait dans le navigateur, depuis un ordinateur ou un téléphone.')}
        </p>
        <ol className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-3 lg:gap-10">
          <li className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/compare/citadine/before-sm.webp"
              srcSet="/compare/citadine/before-md.webp 720w, /compare/citadine/before-sm.webp 1000w"
              sizes={SIZES}
              alt={tr("Photo d'une citadine grise prise sur un parc d'occasion, devant un grillage et un entrepôt")}
              width={1000}
              height={750}
              loading="lazy"
              decoding="async"
              className="block aspect-[4/3] w-full rounded-img object-cover"
            />
            <h3 className={cn(H3, 'mt-6')}><span className="text-as-amber">1</span> {tr('Photographiez la voiture sur le parc')}</h3>
            <p className={cn('mt-2 text-base', SOFT)}>
              {fr(tr('Au smartphone, la voiture entière dans le cadre. Les photos guidées vous montrent où vous placer, dehors comme dedans. Inutile de déplacer la voiture ni d’attendre le beau temps.'))}
            </p>
            <HandArrow dir="right" className="absolute -right-9 top-24 hidden h-6 w-16 text-as-ink lg:block" />
          </li>
          <li className="relative">
            <div className="rounded-img border border-as-line bg-as-surface p-4 lg:aspect-[4/3]">
              <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                {DECORS.map(d => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={d.slug} src={`/background/thumb-${d.slug}.webp`} alt="" width={480} height={360} loading="lazy" decoding="async" className="block aspect-[4/3] w-full rounded-img object-cover" />
                ))}
              </div>
              <p id="verifications" className={cn(NOTE, 'mt-3')}>{tr('Ce que VirtuAuto vérifie')}</p>
              <ul aria-labelledby="verifications" className="mt-1.5 space-y-1.5 text-sm">
                {CHECKS.map(c => (
                  <li key={c} className="flex gap-2"><span className="font-bold text-as-amber" aria-hidden>✓</span>{fr(tr(c))}</li>
                ))}
              </ul>
            </div>
            <h3 className={cn(H3, 'mt-6')}><span className="text-as-amber">2</span> {tr('Choisissez le décor')}</h3>
            <p className={cn('mt-2 text-base', SOFT)}>
              {fr(tr('Quatre décors de concession, ou une photo de votre propre showroom. Jusqu’à vingt photos par lot, toutes dans le même décor.'))}
            </p>
            <HandArrow dir="right" className="absolute -right-9 top-24 hidden h-6 w-16 text-as-ink lg:block" />
          </li>
          <li>
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/compare/citadine/studio-noir-sm.webp"
                srcSet="/compare/citadine/studio-noir-md.webp 720w, /compare/citadine/studio-noir-sm.webp 1000w"
                sizes={SIZES}
                alt={tr('Rendu VirtuAuto de la même citadine dans le décor studio noir')}
                width={1000}
                height={750}
                loading="lazy"
                decoding="async"
                className="block aspect-[4/3] w-full rounded-img object-cover"
              />
              <span className="absolute left-3 top-3 rounded-img bg-as-action px-2 py-0.5 text-sm font-semibold text-as-ink">{tr('Photo d\'annonce')}</span>
            </div>
            <h3 className={cn(H3, 'mt-6')}><span className="text-as-amber">3</span> {tr('Téléchargez, publiez')}</h3>
            <p className={cn('mt-2 text-base', SOFT)}>
              {fr(tr('Le rendu arrive en moins d’une minute, en haute définition. Téléchargez-le seul, ou tout le lot d’un coup, pour vos annonces et vos réseaux.'))}
            </p>
            <p className={cn(NOTE, 'mt-3')}>{fr(tr('Pas de voiture sur la photo ? Le rendu est refusé, et rien n’est débité.'))}</p>
          </li>
        </ol>
      </div>
    </section>
  )
}
