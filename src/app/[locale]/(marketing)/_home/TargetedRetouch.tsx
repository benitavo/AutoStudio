import { cn } from '@/lib/utils'
import { HandArrow } from '@/components/croquis/HandArrow'
import { H2, NOTE, RULE, SOFT } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// The retouch, drawn on the real one (public/features/retouche.webp: the render on the left, the
// same after « Rends la lumière plus chaude et plus douce, comme en fin de journée » on the right).
// The pen loop circles the windows where the warmer light shows most.
export async function TargetedRetouch({ retouchCost }: { retouchCost: number }) {
  const tr = await getTr()
  const examples = [
    tr('« Rends la lumière plus chaude »'),
    tr('« Atténue les reflets sur le pare-brise »'),
    tr('{0} crédit{1} par retouche ; une demande qui modifierait la voiture n’est pas appliquée', [retouchCost, retouchCost > 1 ? 's' : '']),
  ]
  return (
    <section id="retouche" aria-labelledby="retouche-title" className={cn('section-y', RULE)}>
      <div className="page-container grid grid-cols-1 items-center gap-x-10 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 id="retouche-title" className={H2}>{tr('Une retouche, en une phrase.')}</h2>
          <p className={cn('mt-4 text-base md:text-xl', SOFT)}>
            {fr(tr('Un reflet, une lumière trop froide ? Décrivez la correction : elle s’applique au rendu, le reste ne bouge pas. Chaque retouche crée une nouvelle version, l’ancienne reste disponible.'))}
          </p>
          <ul className="mt-5 space-y-2 text-base">
            {examples.map(e => (
              <li key={e} className="border-l-2 border-as-action pl-4">{fr(e)}</li>
            ))}
          </ul>
        </div>
        <figure className="lg:col-span-7">
          <div className="relative aspect-[4/3] overflow-hidden rounded-img bg-as-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/features/retouche.webp"
              alt={tr('Une citadine grise en showroom : à gauche le rendu, à droite le même après une retouche de la lumière, plus chaude')}
              width={1600}
              height={1200}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <span className="absolute bottom-3 left-3 rounded-img bg-as-ink/85 px-2 py-0.5 text-xs font-semibold text-as-cream">{tr('Rendu')}</span>
            <span className="absolute bottom-3 right-3 rounded-img bg-as-action px-2 py-0.5 text-xs font-semibold text-as-ink">{tr('Après la retouche')}</span>
            <svg viewBox="0 0 100 75" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
              <path d="M90 17 C 97 17, 99.5 24, 99 30 C 98.5 37, 96 42, 90 42 C 83 42, 81 36, 81 29.5 C 81 23, 84 17.5, 91 17.5"
                stroke="#fff" strokeWidth="3" strokeDasharray="10 7" vectorEffect="non-scaling-stroke" />
            </svg>
            <p className={cn(NOTE, 'absolute left-[56%] top-[4%] hidden whitespace-nowrap rounded-img bg-as-surface px-2 py-0.5 sm:block')}>
              {tr('la lumière de fin de journée')}
            </p>
            <HandArrow dir="right" className="absolute left-[70%] top-[13%] hidden h-[8%] w-[10%] text-white sm:block" />
          </div>
          <figcaption className={cn('mt-2 text-sm', SOFT)}>
            {fr(tr('Retouche réelle d’un rendu en showroom lumière, avec la consigne « Rends la lumière plus chaude et plus douce, comme en fin de journée ».'))}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}
