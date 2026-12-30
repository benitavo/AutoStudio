import { cn } from '@/lib/utils'
import { fr } from '@/lib/typo'
import { getTr } from '@/i18n/tr.server'
import { PresentationPlayer } from './PresentationPlayer'

// A real presentation video, drawn by the product's own code (render.server.ts) from the renders
// and the inside photo of a real car, a Nissan X-Trail, one per language since its text is in the
// picture (public/features/video, ASSETS.md). Voice and music, as the product makes it; its mileage
// and strong points are examples, and the caption says so. It plays silent on approach
// (PresentationPlayer); the voice is one press away.
export async function PresentationDemo({ className, captionClassName, playerClassName }: { className?: string; captionClassName?: string; playerClassName?: string }) {
  const tr = await getTr()
  const file = `/features/video/presentation-${tr.locale}`
  return (
    <figure className={cn('mx-auto w-full max-w-[20rem]', className)}>
      <PresentationPlayer
        src={`${file}.mp4`}
        poster={`${file}.webp`}
        label={tr('Exemple de vidéo de présentation : un Nissan X-Trail en studio noir, une phrase par image, dite par une voix')}
        soundLabel={tr('Écouter avec le son')}
        className={playerClassName}
      />
      <figcaption className={cn('mt-2 text-sm text-as-muted', captionClassName)}>
        {fr(tr('Vraie vidéo VirtuAuto d’une trentaine de secondes, faite de cinq rendus et d’une photo de l’intérieur, avec la voix et la musique. Kilométrage et points forts d’exemple.'))}
      </figcaption>
    </figure>
  )
}
