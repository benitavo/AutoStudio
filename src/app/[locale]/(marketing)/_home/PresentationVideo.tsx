import { cn } from '@/lib/utils'
import { H2, H3, NOTE, RULE, SOFT } from '@/components/croquis/styles'
import { PresentationDemo } from '@/components/site/PresentationDemo'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// The presentation video (/app/video): shown only while it is on sale, and its text and voice only
// while that option is (costs from AiFeature, null when an admin switched one off).
export async function PresentationVideo({ videoCost, textCost }: { videoCost: number; textCost: number | null }) {
  const tr = await getTr()
  const steps = [
    { title: tr('Choisissez les images'), body: tr('De 1 à 10 images de la même voiture : l’extérieur dans un seul décor, l’intérieur tel que vous l’avez photographié. VirtuAuto les range dans l’ordre d’un essai, que vous pouvez changer.') },
    ...(textCost != null ? [
      { title: tr('Indiquez le véhicule'), body: tr('Marque, modèle, année, et si vous voulez la motorisation, le kilométrage et les points forts de la voiture. VirtuAuto écrit une phrase par image, sur ce qu’elle montre. Vous la corrigez ou vous écrivez la vôtre.') },
      { title: tr('Ajoutez la voix'), body: tr('Une voix de reportage dit chaque phrase pendant que son image est à l’écran, au-dessus de la musique. En français, anglais, espagnol, portugais, italien ou allemand.') },
    ] : []),
  ]
  return (
    <section id="video" aria-labelledby="video-title" className={cn('section-y', RULE)}>
      <div className="page-container grid grid-cols-1 items-center gap-x-10 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 id="video-title" className={H2}>{textCost != null ? tr('Une vidéo qui présente la voiture, avec une voix.') : tr('Une vidéo qui présente la voiture.')}</h2>
          <p className={cn('mt-4 text-base md:text-xl', SOFT)}>
            {fr(tr('Vos images deviennent un petit reportage de 20 à 35 secondes, vertical, carré ou en paysage, prêt pour vos annonces et vos réseaux. Sans tournage ni montage.'))}
          </p>
          <ol className="mt-8 space-y-6">
            {steps.map((s, i) => (
              <li key={s.title}>
                <h3 className={H3}><span className="text-as-amber">{i + 1}</span> {s.title}</h3>
                <p className={cn('mt-1.5 text-base', SOFT)}>{fr(s.body)}</p>
              </li>
            ))}
          </ol>
          <p className={cn(NOTE, 'mt-8')}>
            {textCost != null
              ? fr(tr('Coût en crédits : {0} par vidéo, {1} de plus avec le texte et la voix. La musique est comprise.', [videoCost, textCost]))
              : fr(tr('Coût en crédits : {0} par vidéo. La musique est comprise.', [videoCost]))}
          </p>
        </div>
        <PresentationDemo className="lg:col-span-5" />
      </div>
    </section>
  )
}
