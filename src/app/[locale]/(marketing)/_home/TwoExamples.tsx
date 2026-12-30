import { cn } from '@/lib/utils'
import { Link } from '@/i18n/routing'
import { BeforeAfter } from '@/components/site/BeforeAfter'
import { H2_HOME, NOTE, TEXT_LINK_DARK } from '@/components/croquis/styles'
import { comparePicture, EXAMPLES_NOTE, type CarId, type DecorSlug } from '@/lib/showcase'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'
import { isEditionPath } from '@/i18n/routing-config'

// Announced narrower than a phone shows it, so that it takes the 1000 px file (see Hero).
const SIZES = '(min-width: 768px) 50vw, 75vw'

// Two more cars, edge to edge and side by side: the renders are the section, nothing frames them. The
// whole gallery (every car on every background) is on the features page.
const EXAMPLES: { car: CarId; decor: DecorSlug; note: string; beforeAlt: string; afterAlt: string }[] = [
  {
    car: 'berline',
    decor: 'showroom-nuit',
    note: trKey('Berline électrique · showroom du soir'),
    beforeAlt: trKey("Photo d'origine : une berline blanche sur un parc d'occasion mouillé"),
    afterAlt: trKey('Rendu VirtuAuto : la même berline dans un showroom du soir, sol brillant, mur de lattes de bois et baies vitrées'),
  },
  {
    car: 'suv',
    decor: 'studio-blanc',
    note: trKey('SUV · studio blanc'),
    beforeAlt: trKey("Photo d'origine : un SUV noir sur un parc mouillé, à côté d'un grillage"),
    afterAlt: trKey('Rendu VirtuAuto : le même SUV dans un studio blanc, sol clair'),
  },
]

export async function TwoExamples() {
  const tr = await getTr()
  return (
    <section id="exemples" aria-labelledby="exemples-title" className="on-ink bg-as-night pt-8 text-as-cream md:pt-10">
      <div className="page-container flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h2 id="exemples-title" className={H2_HOME}>{tr('D\'autres voitures, rendues telles quelles.')}</h2>
        {(tr.locale === 'fr' || isEditionPath('/features', tr.locale)) && (
          <Link href="/features#exemples" className={cn(TEXT_LINK_DARK, 'inline-flex min-h-11 items-center rounded-img text-base')}>
            {tr('Essayer toutes les voitures sur tous les décors')}
          </Link>
        )}
      </div>
      <div className="mt-10 grid grid-cols-1 gap-1 md:mt-10 md:grid-cols-2">
        {EXAMPLES.map(e => (
          <figure key={e.car} className="relative">
            <BeforeAfter
              before={{ ...comparePicture(e.car, 'before'), alt: tr(e.beforeAlt) }}
              after={{ ...comparePicture(e.car, e.decor), alt: tr(e.afterAlt) }}
              sizes={SIZES}
              rounded="rounded-none"
              className="md:aspect-[3/2]"
            />
            <figcaption className="pointer-events-none absolute bottom-4 left-4 rounded-img bg-as-night/80 px-3 py-1.5 text-sm font-semibold text-as-cream">{tr(e.note)}</figcaption>
          </figure>
        ))}
      </div>
      <p className={cn(NOTE, 'page-container py-5 text-[15px] text-as-cream/70')}>{fr(tr(EXAMPLES_NOTE))}</p>
    </section>
  )
}
