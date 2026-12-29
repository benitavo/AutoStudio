import { cn } from '@/lib/utils'
import { Link } from '@/i18n/routing'
import { BeforeAfter } from '@/components/site/BeforeAfter'
import { H2, NOTE, RULE, SOFT, TEXT_LINK } from '@/components/croquis/styles'
import { comparePicture, EXAMPLES_NOTE, type CarId, type DecorSlug } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { isEditionPath } from '@/i18n/routing-config'

// Two more cars, captioned by hand (car, background), as Florelis shows two more projects. The
// whole gallery (every car on every background) is on the features page.
const EXAMPLES: { car: CarId; decor: DecorSlug; note: string; beforeAlt: string; afterAlt: string; sizes: string }[] = [
  {
    car: 'berline',
    decor: 'showroom-nuit',
    note: trKey('Berline électrique · showroom du soir'),
    beforeAlt: trKey("Photo d'origine : une berline blanche sur un parc d'occasion mouillé"),
    afterAlt: trKey('Rendu VirtuAuto : la même berline dans un showroom du soir, sol brillant, mur de lattes de bois et baies vitrées'),
    sizes: '(min-width: 1280px) 670px, (min-width: 768px) 56vw, calc(100vw - 40px)',
  },
  {
    car: 'suv',
    decor: 'studio-blanc',
    note: trKey('SUV · studio blanc'),
    beforeAlt: trKey("Photo d'origine : un SUV noir sur un parc mouillé, à côté d'un grillage"),
    afterAlt: trKey('Rendu VirtuAuto : le même SUV dans un studio blanc, sol clair'),
    sizes: '(min-width: 1280px) 500px, (min-width: 768px) 42vw, calc(100vw - 40px)',
  },
]

export async function TwoExamples() {
  const tr = await getTr()
  return (
    <section id="exemples" aria-labelledby="exemples-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <h2 id="exemples-title" className={cn(H2, 'max-w-[14em]')}>{tr('D\'autres voitures, rendues telles quelles.')}</h2>
        <p className={cn('mt-4 max-w-[38em] text-base md:text-lg', SOFT)}>{fr(tr(EXAMPLES_NOTE))}</p>
        <div className="mt-10 grid grid-cols-1 items-start gap-x-8 gap-y-12 md:grid-cols-[minmax(0,4fr)_minmax(0,3fr)]">
          {EXAMPLES.map(e => (
            <figure key={e.car}>
              <BeforeAfter
                before={{ ...comparePicture(e.car, 'before'), alt: tr(e.beforeAlt) }}
                after={{ ...comparePicture(e.car, e.decor), alt: tr(e.afterAlt) }}
                sizes={e.sizes}
              />
              <figcaption className={cn(NOTE, 'mt-3')}>{tr(e.note)}</figcaption>
            </figure>
          ))}
        </div>
        {(tr.locale === 'fr' || isEditionPath('/features', tr.locale)) && (
          <Link href="/features#exemples" className={cn(TEXT_LINK, 'mt-10 inline-flex min-h-11 items-center rounded-img text-base')}>
            {tr('Essayer toutes les voitures sur tous les décors')}
          </Link>
        )}
      </div>
    </section>
  )
}
