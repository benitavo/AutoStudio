import { cn } from '@/lib/utils'
import { fr } from '@/lib/typo'
import { Annotated, type Note } from '@/components/croquis/Annotated'
import { H2, H3, RULE, SOFT } from '@/components/croquis/styles'
import { comparePicture } from '@/lib/showcase'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'

// One render read like a plan (Florelis' annotated sketch): what a buyer's eye checks on a render,
// each disc on the render of the citadine in the daylight showroom
// (public/compare/citadine/showroom-lumiere, 4:3), compared with its photo on 14/12/2026:
// 1. the rear wheel mirrored in the tiles; 2. the dark line where the front tyre meets the floor
// (the rear one has it too); 3. the windscreen, where the showroom now shows through instead of the
// car park; 4. the plate, already blank on the photo and blank on the render. AutoStudio never
// blurs a plate itself (the prompt keeps it as photographed), so the note says where it was masked.
const NOTES: Note[] = [
  { x: 86, y: 77, label: trKey('Reflet de la voiture dans le carrelage'), labelAt: [68, 92] },
  { x: 51, y: 87, label: trKey('Ombre de contact sous chaque roue : la voiture est posée'), labelAt: [22, 95] },
  { x: 44, y: 37, label: trKey('Vitres : le showroom se voit au travers, plus le parking'), labelAt: [52, 13] },
  { x: 18, y: 68, label: trKey('Plaque masquée sur la photo : elle le reste sur le rendu'), labelAt: [2, 83] },
]

const ROWS: [string, string][] = [
  [trKey('Le décor : murs, baies vitrées, plafond'), trKey('La voiture : carrosserie, couleur, jantes')],
  [trKey("Ce qu'on voit à travers les vitres"), trKey('La plaque, masquée ou non, et les inscriptions déjà présentes')],
  [trKey("Le sol, le reflet de la voiture et l'ombre de contact sous chaque roue"), trKey("Le cadrage et l'angle de votre photo")],
]

export async function AnnotatedRender() {
  const tr = await getTr()
  // The labels are French keys, translated here: the client component shows them as given.
  const notes = NOTES.map(n => ({ ...n, label: tr(n.label) }))
  return (
    <section aria-labelledby="annote-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <div className="grid grid-cols-1 items-end gap-x-10 gap-y-4 lg:grid-cols-12">
          <h2 id="annote-title" className={cn(H2, 'lg:col-span-7')}>{tr('Le décor change. La voiture, non.')}</h2>
          <p className={cn('text-base md:text-lg lg:col-span-5', SOFT)}>
            {fr(tr('Un vrai rendu, lu comme un plan : ce que le décor apporte, et ce qui reste exactement comme sur votre photo.'))}
          </p>
        </div>
        <Annotated
          {...comparePicture('citadine', 'showroom-lumiere')}
          before={comparePicture('citadine', 'before')}
          alt={tr("Rendu AutoStudio : citadine grise garée le long de la vitrine d'un showroom, sol de pierre clair")}
          beforeAlt={tr("Photo d'origine : la même citadine sur un parc d'occasion, devant un grillage")}
          notes={notes}
          sizes="(min-width: 1280px) 1184px, calc(100vw - 40px)"
          className="mt-10"
        />
        <table className="mt-12 w-full max-w-4xl text-left text-sm md:text-base">
          <caption className={cn(H3, 'mb-3 text-left')}>{tr('Ce qui change, ce qui ne bouge pas')}</caption>
          <thead>
            <tr className="border-y-2 border-as-ink">
              <th scope="col" className="w-1/2 py-2 pr-4 font-semibold">{tr('Ce qui change')}</th>
              <th scope="col" className="py-2 font-semibold">{tr('Ce qui ne bouge pas')}</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([change, kept]) => (
              <tr key={change} className="border-b border-as-line align-top">
                <td className="py-2.5 pr-4">{tr(change)}</td>
                <td className="py-2.5">{tr(kept)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
