import { cn } from '@/lib/utils'
import { H2, NOTE, RULE, SOFT } from '@/components/croquis/styles'
import { GuidedAngles, GuidedScreen } from '@/components/site/GuidedAngles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { trKey } from '@/i18n/tr-core'

// The guided shoot of the editor: what the phone shows, then the fourteen views. The height advice
// is about the outside photos; inside, only the way the phone leans is said (guided-shots.ts).
const POINTS = [
  trKey('Un gabarit à l’écran montre où placer la voiture, et un plan où vous tenir'),
  trKey('Trop haut, trop bas, penché : le téléphone vous le dit avant la photo'),
  trKey('Extérieur, intérieur, ou les deux : une vue se passe ou se reprend d’un geste'),
]

export async function GuidedPhotos() {
  const tr = await getTr()
  return (
    <section id="photos-guidees" aria-labelledby="photos-guidees-title" className={cn('section-y', RULE)}>
      <div className="page-container">
        <div className="grid grid-cols-1 items-center gap-x-10 gap-y-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h2 id="photos-guidees-title" className={H2}>{tr('14 angles guidés, dehors et dedans.')}</h2>
            <p className={cn('mt-4 text-base md:text-xl', SOFT)}>
              {fr(tr('Pas besoin d’être photographe. Ouvrez les photos guidées sur votre téléphone : VirtuAuto vous mène d’une vue à l’autre, 7 autour de la voiture et 7 dans l’habitacle.'))}
            </p>
            <ul className="mt-5 space-y-2 text-base">
              {POINTS.map(p => (
                <li key={p} className="border-l-2 border-as-action pl-4">{fr(tr(p))}</li>
              ))}
            </ul>
            <p className={cn(NOTE, 'mt-5')}>
              {fr(tr('Sur les vues intérieures, le décor peut aussi remplacer ce qu’on voit par les vitres. C’est au choix.'))}
            </p>
          </div>
          <GuidedScreen className="lg:col-span-6" />
        </div>
        <GuidedAngles className="mt-14" />
      </div>
    </section>
  )
}
