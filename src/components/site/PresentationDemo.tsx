import { cn } from '@/lib/utils'
import { SOFT } from '@/components/croquis/styles'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'

// A real presentation video, drawn by the product's own code (render.server.ts) from the renders
// and the inside photo of a real car, a Nissan X-Trail, one per language since its text is in the
// picture (public/features/video, ASSETS.md). Voice and music, as the product makes it; its mileage
// and strong points are examples, and the caption says so. Nothing is downloaded before the visitor
// presses play.
export async function PresentationDemo({ className }: { className?: string }) {
  const tr = await getTr()
  const file = `/features/video/presentation-${tr.locale}`
  return (
    <figure className={cn('mx-auto w-full max-w-[20rem]', className)}>
      <video
        controls
        playsInline
        preload="none"
        poster={`${file}.webp`}
        width={540}
        height={960}
        aria-label={tr('Exemple de vidéo de présentation : un Nissan X-Trail en studio noir, une phrase par image, dite par une voix')}
        className="block aspect-[9/16] w-full rounded-card bg-as-ink object-cover"
      >
        <source src={`${file}.mp4`} type="video/mp4" />
      </video>
      <figcaption className={cn('mt-2 text-sm', SOFT)}>
        {fr(tr('Vraie vidéo VirtuAuto d’une trentaine de secondes, faite de cinq rendus et d’une photo de l’intérieur, avec la voix et la musique. Kilométrage et points forts d’exemple.'))}
      </figcaption>
    </figure>
  )
}
